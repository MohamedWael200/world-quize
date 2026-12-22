const PRAISE_MESSAGES = [
    'أحسنت يا بطل!',
    'إجابة دقيقة وممتازة!',
    'تركيز عالٍ جداً، كمل!',
    'ممتاز! موقعها بقى محفوظ في دماغك.',
    'رائع! خطوة قوية نحو الإتقان.'
];

const ENCOURAGEMENT_MESSAGES = [
    'قريبة جداً، جرّب مرة تانية وركّز على التلميح.',
    'مش دي، بص على الحدود والاتجاهات وحاول تاني.',
    'محاولة كويسة، التلميح التالي هيساعدك.'
];

const DIFFICULTY_CONFIG = {
    easy:   { maxAttempts: Infinity, autoHints: true,  timerSec: null, basePoints: 50 },
    medium: { maxAttempts: 3,        autoHints: false, timerSec: null, basePoints: 100 },
    hard:   { maxAttempts: 2,        autoHints: false, timerSec: 25,   basePoints: 150 }
};

export class QuizEngine {
    constructor({ countries, hintsEngine, sound, mapController, onStateChange, onRevisionAdd, onReward }) {
        this.allCountries = countries;
        this.hintsEngine = hintsEngine;
        this.sound = sound;
        this.map = mapController;
        this.onStateChange = onStateChange;
        this.onRevisionAdd = onRevisionAdd;
        this.onReward = onReward;

        this.queue = [];
        this.currentIndex = 0;
        this.attempts = 0;
        this.hintsShown = 0;
        this.score = 0;
        this.streak = 0;
        this.bestStreak = 0;
        this.correctCount = 0;
        this.wrongCount = 0;
        this.difficulty = 'medium';
        this.region = 'world';
        this.timerId = null;
        this.timeLeft = null;
        this.locked = false;
        this.revealedCountries = new Set();
    }

    filterPool(region, difficulty) {
        let pool = [...this.allCountries];
        if (region === 'arab') {
            pool = pool.filter(c => c.is_arab_world);
        } else if (region !== 'world') {
            pool = pool.filter(c => c.continent === region);
        }

        if (difficulty === 'easy') {
            const easyPool = pool.filter(c => c.difficulty === 'easy' || c.is_arab_world);
            if (easyPool.length >= 5) pool = easyPool;
        } else if (difficulty === 'medium') {
            const medPool = pool.filter(c => c.difficulty !== 'hard');
            if (medPool.length >= 5) pool = medPool;
        }
        return pool;
    }

    start({ region = 'world', difficulty = 'medium', questionCount = 10, enableTimer = false }) {
        this.stopTimer();
        this.region = region;
        this.difficulty = difficulty;
        this.score = 0;
        this.streak = 0;
        this.bestStreak = 0;
        this.correctCount = 0;
        this.wrongCount = 0;
        this.currentIndex = 0;
        this.revealedCountries.clear();
        this.map.resetColors();

        const pool = this.filterPool(region, difficulty);
        const shuffled = pool.sort(() => Math.random() - 0.5);
        const count = questionCount === 'all' ? shuffled.length : Math.min(Number(questionCount) || 10, shuffled.length);
        this.queue = shuffled.slice(0, count);

        this.useTimer = difficulty === 'hard' || Boolean(enableTimer);
        this.prepareQuestion();
    }

    getCurrentCountry() {
        return this.queue[this.currentIndex] || null;
    }

    prepareQuestion() {
        this.stopTimer();
        this.attempts = 0;
        this.hintsShown = 0;
        this.locked = false;

        const target = this.getCurrentCountry();
        if (!target) {
            this.emit('finished');
            return;
        }

        const cfg = DIFFICULTY_CONFIG[this.difficulty];
        let initialHint = null;
        if (cfg.autoHints) {
            initialHint = this.hintsEngine.getHintAtStep(target, 0, this.difficulty);
            if (initialHint) this.hintsShown = 1;
        }

        if (this.useTimer && cfg.timerSec) {
            this.timeLeft = cfg.timerSec;
            this.startTimer();
        } else {
            this.timeLeft = null;
        }

        this.emit('question', {
            questionText: `أين تقع ${target.name_ar} على الخريطة؟`,
            hint: initialHint,
            feedback: null,
            feedbackType: 'neutral'
        });
    }

    startTimer() {
        this.stopTimer();
        this.timerId = setInterval(() => {
            this.timeLeft -= 1;
            this.emit('tick', { timeLeft: this.timeLeft });
            if (this.timeLeft <= 0) {
                this.handleExhausted('انتهى الوقت المحدد للسؤال.');
            }
        }, 1000);
    }

    stopTimer() {
        if (this.timerId) {
            clearInterval(this.timerId);
            this.timerId = null;
        }
    }

    requestManualHint() {
        const target = this.getCurrentCountry();
        if (!target || this.locked) return;
        const hints = this.hintsEngine.getHintsForCountry(target);
        const nextIdx = Math.min(this.hintsShown, hints.length - 1);
        const hint = hints[nextIdx];
        this.hintsShown = Math.min(this.hintsShown + 1, hints.length);
        this.emit('hint', { hint });
    }

    handleMapClick(iso) {
        const target = this.getCurrentCountry();
        if (!target || this.locked) return;

        this.attempts += 1;

        if (iso === target.iso) {
            this.handleCorrect(target);
        } else {
            this.handleWrong(target, iso);
        }
    }

    handleCorrect(target) {
        this.locked = true;
        this.stopTimer();

        const cfg = DIFFICULTY_CONFIG[this.difficulty];
        const firstTryBonus = this.attempts === 1 ? 25 : 0;
        const noHintBonus = this.hintsShown === 0 ? 25 : 0;
        const earned = cfg.basePoints + firstTryBonus + noHintBonus;

        this.score += earned;
        this.streak += 1;
        this.bestStreak = Math.max(this.bestStreak, this.streak);
        this.correctCount += 1;
        this.revealedCountries.add(target.iso);

        this.map.setCountryColor(target.iso, '#10b981');
        this.map.focusCountry(target.lat, target.lng, 1.5);
        this.sound.playSuccess();

        const praise = PRAISE_MESSAGES[Math.floor(Math.random() * PRAISE_MESSAGES.length)];
        if (this.onReward) {
            this.onReward({
                country: target,
                points: earned,
                streak: this.streak,
                firstTry: this.attempts === 1,
                noHints: this.hintsShown === 0
            });
        }

        this.emit('correct', {
            country: target,
            earned,
            feedback: `${praise} (${target.name_ar}) +${earned} نقطة`,
            feedbackType: 'success'
        });

        setTimeout(() => {
            this.currentIndex += 1;
            this.prepareQuestion();
        }, 1650);
    }

    handleWrong(target, clickedIso) {
        this.wrongCount += 1;
        this.streak = 0;
        this.sound.playWrong();

        if (clickedIso) {
            this.map.flashCountry(clickedIso, '#f43f5e', 850);
        }

        if (this.onRevisionAdd) {
            this.onRevisionAdd(target.iso, { mistakes: 1, attempts: this.attempts, usedHint: this.hintsShown > 0 });
        }

        const cfg = DIFFICULTY_CONFIG[this.difficulty];
        if (this.attempts >= cfg.maxAttempts) {
            this.handleExhausted('انتهت المحاولات المسموحة لهذه الدولة.');
            return;
        }

        let nextHint = null;
        if (cfg.autoHints || this.attempts >= 2) {
            nextHint = this.hintsEngine.getHintAtStep(target, this.hintsShown, this.difficulty);
            this.hintsShown += 1;
        }

        const msg = ENCOURAGEMENT_MESSAGES[Math.floor(Math.random() * ENCOURAGEMENT_MESSAGES.length)];
        this.emit('wrong', {
            feedback: msg,
            hint: nextHint,
            feedbackType: 'error'
        });
    }

    handleExhausted(reason) {
        this.locked = true;
        this.stopTimer();
        this.streak = 0;

        const target = this.getCurrentCountry();
        if (!target) return;

        this.revealedCountries.add(target.iso);
        this.map.setCountryColor(target.iso, '#f59e0b');
        this.map.focusCountry(target.lat, target.lng, 1.45);

        if (this.onRevisionAdd) {
            this.onRevisionAdd(target.iso, { mistakes: 1, attempts: this.attempts, usedHint: true, failed: true });
        }

        const explanation = `${reason} الدولة هي **${target.name_ar}** — تقع في ${target.continent_ar || target.continent}${target.capital ? ` وعاصمتها ${target.capital}` : ''}.`;

        this.emit('revealed', {
            country: target,
            feedback: explanation,
            feedbackType: 'warning'
        });

        setTimeout(() => {
            this.currentIndex += 1;
            this.prepareQuestion();
        }, 3400);
    }

    emit(event, payload = {}) {
        if (!this.onStateChange) return;
        this.onStateChange({
            event,
            index: this.currentIndex,
            total: this.queue.length,
            score: this.score,
            streak: this.streak,
            bestStreak: this.bestStreak,
            correctCount: this.correctCount,
            wrongCount: this.wrongCount,
            timeLeft: this.timeLeft,
            revealedCountries: this.revealedCountries,
            ...payload
        });
    }
}