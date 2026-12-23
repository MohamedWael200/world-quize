<!DOCTYPE html>
<html lang="ar" dir="rtl" data-theme="dark">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>تحدي خريطة العالم | World Map Challenge</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="preconnect" href="https://unpkg.com" crossorigin>
    <link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap">
    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="{{ asset('css/world-map.css') }}">
</head>
<body class="antialiased">
    <header class="site-header sticky top-0 z-40 border-b border-white/10 backdrop-blur-md">
        <div class="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4">
            <button id="btn-home" type="button" aria-label="العودة إلى الرئيسية" class="flex items-center gap-2.5 sm:gap-3 text-right focus:outline-none min-w-0">
                <div class="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-400 text-lg sm:text-xl">
                    🌍
                </div>
                <div class="min-w-0">
                    <h1 class="text-base sm:text-lg font-extrabold leading-tight truncate">تحدي خريطة العالم</h1>
                    <p class="text-[11px] sm:text-xs text-slate-400 truncate">للصف الثالث الثانوي</p>
                </div>
            </button>

            <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button id="btn-toggle-map-mode" type="button" aria-label="تبديل وضع الخريطة بين ثلاثي وثنائي الأبعاد" class="btn-touch px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-white/15 hover:border-amber-400/50 transition whitespace-nowrap">
                    🗺️ خريطة 2D
                </button>
                <button id="btn-toggle-sound" type="button" aria-label="كتم أو تشغيل الصوت" class="btn-touch p-2 rounded-lg border border-white/15 hover:border-amber-400/50 transition" title="كتم / تشغيل الصوت">
                    🔊
                </button>
                <button id="btn-toggle-theme" type="button" aria-label="تبديل المظهر الداكن والفاتح" class="btn-touch p-2 rounded-lg border border-white/15 hover:border-amber-400/50 transition" title="تبديل المظهر">
                    🌙
                </button>
            </div>
        </div>
    </header>

    <!-- Achievement Toast -->
    <div id="achievement-toast" role="status" aria-live="polite" class="hidden app-toast surface-card rounded-2xl px-4 py-3 border border-amber-400/50 flex items-center gap-3">
        <span class="text-2xl shrink-0">🏆</span>
        <div class="min-w-0">
            <div class="text-xs text-amber-400 font-bold">إنجاز جديد!</div>
            <div id="achievement-toast-text" class="text-sm font-extrabold text-white break-words"></div>
        </div>
    </div>

    <!-- Notice Toast (replaces native alert()) -->
    <div id="notice-toast" role="alert" aria-live="polite" class="hidden app-toast app-toast-top surface-card rounded-2xl px-4 py-3 border border-amber-400/40 flex items-center justify-between gap-3">
        <div id="notice-toast-text" class="text-sm font-bold text-white break-words"></div>
        <button id="btn-notice-close" type="button" aria-label="إغلاق الإشعار" class="px-2 py-1 rounded-lg text-xs font-bold text-slate-300 hover:text-white shrink-0">✕</button>
    </div>

    <!-- In-App Accessible Confirm Dialog (replaces native confirm()) -->
    <div id="app-dialog" role="dialog" aria-modal="true" aria-labelledby="app-dialog-title" aria-describedby="app-dialog-message" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
        <div class="dialog-panel surface-card rounded-2xl p-5 w-full max-w-sm space-y-4 border border-white/15">
            <h3 id="app-dialog-title" class="text-lg font-extrabold text-white"></h3>
            <p id="app-dialog-message" class="text-sm text-slate-300 leading-relaxed"></p>
            <div class="flex flex-wrap justify-end gap-2 pt-1">
                <button id="app-dialog-cancel" type="button" class="btn-touch px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-bold text-white">
                    إلغاء
                </button>
                <button id="app-dialog-confirm" type="button" class="btn-touch px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-sm font-extrabold text-slate-950">
                    تأكيد
                </button>
            </div>
        </div>
    </div>

    <main class="main-shell max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-6">
        <!-- HOME SCREEN -->
        <section id="screen-home" class="screen active">
            <div class="grid lg:grid-cols-12 gap-4 sm:gap-6 items-start">
                <div class="lg:col-span-5 order-2 lg:order-1 space-y-4">
                    <span class="inline-block px-3 py-1 rounded-full text-xs font-bold bg-amber-400/15 text-amber-400 border border-amber-400/30">
                        تعلّم الجغرافيا بطريقة تفاعلية
                    </span>
                    <h2 class="text-3xl sm:text-4xl font-extrabold leading-snug">
                        أتقن خريطة العالم، الدول، والحدود بثقة
                    </h2>
                    <h5 class="text-xl sm:text-4xl font-extrabold leading-snug">
                       اشطر ملوكه في الدنيا كلها 🐥
                    </h5>
                    <p class="text-slate-400 text-base leading-relaxed">
                        أداة تدريبية حديثة مخصصة لطلاب الثانوية العامة لحفظ مواقع الدول وعواصمها وجيرانها عبر كرة أرضية تفاعلية ثلاثية الأبعاد.
                    </p>

                    <div class="surface-card rounded-2xl p-4 space-y-3">
                        <div class="grid sm:grid-cols-3 gap-3">
                            <div>
                                <label for="select-region" class="block text-xs text-slate-400 mb-1">المنطقة</label>
                                <select id="select-region" class="w-full rounded-lg bg-slate-900/70 border border-white/15 px-3 py-2 text-sm text-white">
                                    <option value="world">العالم كله</option>
                                    <option value="arab">الوطن العربي</option>
                                    <option value="Africa">أفريقيا</option>
                                    <option value="Asia">آسيا</option>
                                    <option value="Europe">أوروبا</option>
                                    <option value="North America">أمريكا الشمالية</option>
                                    <option value="Central America">أمريكا الوسطى</option>
                                    <option value="Caribbean">الكاريبي</option>
                                    <option value="South America">أمريكا الجنوبية</option>
                                    <option value="Oceania">أوقيانوسيا</option>
                                </select>
                            </div>
                            <div>
                                <label for="select-difficulty" class="block text-xs text-slate-400 mb-1">الصعوبة</label>
                                <select id="select-difficulty" class="w-full rounded-lg bg-slate-900/70 border border-white/15 px-3 py-2 text-sm text-white">
                                    <option value="easy">سهل</option>
                                    <option value="medium" selected>متوسط</option>
                                    <option value="hard">صعب</option>
                                </select>
                            </div>
                            <div>
                                <label for="select-count" class="block text-xs text-slate-400 mb-1">عدد الأسئلة</label>
                                <select id="select-count" class="w-full rounded-lg bg-slate-900/70 border border-white/15 px-3 py-2 text-sm text-white">
                                    <option value="5">5 أسئلة</option>
                                    <option value="10" selected>10 أسئلة</option>
                                    <option value="20">20 سؤال</option>
                                    <option value="all">كل المنطقة</option>
                                </select>
                            </div>
                        </div>

                        <div class="grid sm:grid-cols-2 gap-3 pt-1">
                            <button id="btn-start-quiz" type="button" class="w-full py-3 rounded-xl bg-amber-400 text-slate-950 font-extrabold hover:bg-amber-300 transition shadow-lg shadow-amber-400/20">
                                🎯 اختبرني (Quiz)
                            </button>
                            <button id="btn-start-fill" type="button" class="w-full py-3 rounded-xl bg-emerald-500 text-slate-950 font-extrabold hover:bg-emerald-400 transition">
                                ✍️ املأ الخريطة
                            </button>
                        </div>
                        <button id="btn-open-revision" type="button" class="w-full py-2.5 rounded-xl border border-rose-400/40 text-rose-300 font-bold hover:bg-rose-500/10 transition text-sm">
                            🔄 راجع أخطائي
                        </button>
                    </div>

                    <!-- Gamification Summary Card -->
                    <div class="surface-card rounded-2xl p-4 space-y-3">
                        <div class="flex items-center justify-between">
                            <div>
                                <div class="text-xs text-slate-400">المستوى والخبرة</div>
                                <div class="text-lg font-extrabold text-amber-400">
                                    <span id="hud-level">مستوى 1</span> • <span id="hud-xp">0 XP</span>
                                </div>
                            </div>
                            <div class="text-left">
                                <div class="text-xs text-slate-400">أفضل سلسلة</div>
                                <div id="hud-best-streak" class="text-lg font-extrabold text-emerald-400">🔥 0</div>
                            </div>
                        </div>

                        <div class="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div id="hud-xp-bar" class="h-full bg-amber-400 transition-all duration-300" style="width: 0%"></div>
                        </div>

                        <div class="flex flex-wrap gap-2 pt-1">
                            <button id="btn-open-stats" type="button" class="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold">
                                📊 الإحصائيات
                            </button>
                            <button id="btn-reset-progress" type="button" class="px-3 py-2 rounded-xl border border-rose-500/35 text-rose-300 hover:bg-rose-500/10 text-xs font-bold">
                                🗑️ إعادة ضبط
                            </button>
                        </div>

                        <div id="badges-grid" class="flex flex-wrap gap-1.5 pt-1"></div>
                    </div>
                </div>

                <div class="lg:col-span-7 order-1 lg:order-2">
                    <div id="home-map-slot">
                        <!-- Shared Map Viewport -->
                        <div id="map-wrapper" class="map-viewport">
                            <div id="globe-container" class="w-full h-full"></div>
                            <div id="map-2d-container" class="w-full h-full hidden"></div>
                            <div id="map-loading" class="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 z-20 gap-3">
                                <div class="w-10 h-10 border-4 border-amber-400 border-t-transparent rounded-full animate-spin"></div>
                                <p class="text-sm font-semibold text-amber-300">جاري تحميل الخريطة والبيانات...</p>
                            </div>
                            <div id="map-tooltip" class="map-tooltip opacity-0"></div>
                            <button id="btn-reset-view" type="button" class="map-reset-btn" title="إعادة ضبط الكاميرا والتكبير" aria-label="إعادة ضبط الكاميرا والتكبير">
                                🧭 إعادة العرض
                            </button>
                            <div id="selected-country-badge" class="hidden absolute bottom-4 right-4 z-20 surface-card rounded-xl px-4 py-2 text-sm font-bold text-amber-300"></div>
                        </div>
                    </div>
                    <p class="text-xs text-slate-400 mt-2 text-center">
                        استخدم الماوس أو اللمس للتدوير والتكبير. اضغط على أي دولة لاختبار التحديد.
                    </p>
                </div>
            </div>
        </section>

        <!-- QUIZ / PLAY WORKSPACE -->
        <section id="screen-play" class="screen space-y-4">
            <div class="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div class="space-y-1">
                    <div class="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        <span id="quiz-progress-text">السؤال 1 من 10</span>
                        <span>•</span>
                        <span id="quiz-streak-text" class="text-amber-400 font-bold">🔥 سلسلة: 0</span>
                        <span id="quiz-timer-badge" class="hidden px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold">⏱️ 25s</span>
                    </div>
                    <h3 id="quiz-question" class="text-2xl sm:text-3xl font-extrabold text-white"></h3>
                </div>

                <div class="flex items-center gap-3">
                    <div class="text-left">
                        <div class="text-xs text-slate-400">النقاط</div>
                        <div id="quiz-score" class="text-xl font-extrabold text-amber-400">0</div>
                    </div>
                    <button id="btn-request-hint" type="button" class="px-3.5 py-2 rounded-xl border border-amber-400/40 text-amber-300 text-sm font-bold hover:bg-amber-400/10 transition">
                        💡 تلميح
                    </button>
                    <button id="btn-back-home" type="button" class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold">
                        خروج
                    </button>
                </div>
            </div>

            <div class="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div id="quiz-progress-bar" class="h-full bg-emerald-400 transition-all duration-300" style="width: 0%"></div>
            </div>

            <div id="quiz-hint-box" role="status" aria-live="polite" class="hidden rounded-xl px-4 py-3 bg-amber-400/10 border border-amber-400/30 text-amber-200 text-sm font-semibold"></div>
            <div id="quiz-feedback-box" role="status" aria-live="polite" class="hidden rounded-xl px-4 py-3 text-base font-bold"></div>

            <!-- Summary card shown on finish -->
            <div id="quiz-summary-card" class="hidden surface-card rounded-2xl p-6 text-center space-y-4">
                <h3 class="text-2xl font-extrabold text-emerald-400">انتهت الجولة!</h3>
                <div class="grid grid-cols-3 gap-4 max-w-md mx-auto">
                    <div class="p-3 rounded-xl bg-slate-900/60">
                        <div class="text-xs text-slate-400">النقاط</div>
                        <div id="summary-score" class="text-2xl font-extrabold text-amber-400">0</div>
                    </div>
                    <div class="p-3 rounded-xl bg-slate-900/60">
                        <div class="text-xs text-slate-400">صحيح</div>
                        <div id="summary-correct" class="text-2xl font-extrabold text-emerald-400">0</div>
                    </div>
                    <div class="p-3 rounded-xl bg-slate-900/60">
                        <div class="text-xs text-slate-400">أطول سلسلة</div>
                        <div id="summary-streak" class="text-2xl font-extrabold text-sky-400">0</div>
                    </div>
                </div>
                <div class="flex justify-center gap-3">
                    <button id="btn-retry-quiz" type="button" class="px-5 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold hover:bg-amber-300">
                        إعادة المحاولة
                    </button>
                    <button id="btn-summary-home" type="button" class="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold">
                        الرئيسية
                    </button>
                </div>
            </div>

            <div id="play-map-slot"></div>
        </section>

        <!-- FILL THE MAP WORKSPACE -->
        <section id="screen-fill" class="screen space-y-4">
            <div class="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div class="grid grid-cols-3 sm:grid-cols-6 gap-3 text-center flex-1">
                    <div class="p-2 rounded-xl bg-slate-900/60">
                        <div class="text-[11px] text-slate-400">الإجمالي</div>
                        <div id="fill-total" class="text-lg font-extrabold">0</div>
                    </div>
                    <div class="p-2 rounded-xl bg-slate-900/60">
                        <div class="text-[11px] text-slate-400">مكتمل</div>
                        <div id="fill-completed" class="text-lg font-extrabold text-emerald-400">0</div>
                    </div>
                    <div class="p-2 rounded-xl bg-slate-900/60">
                        <div class="text-[11px] text-slate-400">متبقي</div>
                        <div id="fill-remaining" class="text-lg font-extrabold text-sky-400">0</div>
                    </div>
                    <div class="p-2 rounded-xl bg-slate-900/60">
                        <div class="text-[11px] text-slate-400">النسبة</div>
                        <div id="fill-pct" class="text-lg font-extrabold text-amber-400">0%</div>
                    </div>
                    <div class="p-2 rounded-xl bg-slate-900/60">
                        <div class="text-[11px] text-slate-400">الأخطاء</div>
                        <div id="fill-mistakes" class="text-lg font-extrabold text-rose-400">0</div>
                    </div>
                    <div class="p-2 rounded-xl bg-slate-900/60">
                        <div class="text-[11px] text-slate-400">النقاط</div>
                        <div id="fill-score" class="text-lg font-extrabold text-amber-300">0</div>
                    </div>
                </div>
                <button id="btn-fill-exit" type="button" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold">
                    خروج
                </button>
            </div>

            <!-- Fill Completion Summary Card -->
            <div id="fill-summary-card" class="hidden surface-card rounded-2xl p-6 text-center space-y-4">
                <h3 class="text-2xl font-extrabold text-emerald-400">أحسنت! أكملت جميع الدول 🎉</h3>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-xl mx-auto">
                    <div class="p-3 rounded-xl bg-slate-900/60">
                        <div class="text-xs text-slate-400">النقاط</div>
                        <div id="fill-summary-score" class="text-2xl font-extrabold text-amber-400">0</div>
                    </div>
                    <div class="p-3 rounded-xl bg-slate-900/60">
                        <div class="text-xs text-slate-400">المكتمل</div>
                        <div id="fill-summary-completed" class="text-2xl font-extrabold text-emerald-400">0 / 0</div>
                    </div>
                    <div class="p-3 rounded-xl bg-slate-900/60">
                        <div class="text-xs text-slate-400">الأخطاء</div>
                        <div id="fill-summary-mistakes" class="text-2xl font-extrabold text-rose-400">0</div>
                    </div>
                    <div class="p-3 rounded-xl bg-slate-900/60">
                        <div class="text-xs text-slate-400">الدقة</div>
                        <div id="fill-summary-accuracy" class="text-2xl font-extrabold text-sky-400">100%</div>
                    </div>
                </div>
                <div class="flex flex-wrap justify-center gap-3">
                    <button id="btn-fill-retry" type="button" class="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold hover:bg-emerald-400">
                        إعادة الجولة
                    </button>
                    <button id="btn-fill-summary-home" type="button" class="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold">
                        الرئيسية
                    </button>
                </div>
            </div>

            <div class="grid lg:grid-cols-12 gap-4">
                <div class="lg:col-span-8 space-y-3">
                    <div id="fill-map-slot"></div>

                    <!-- Country Answer Box -->
                    <div id="fill-answer-card" class="surface-card rounded-2xl p-4 space-y-3">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div id="fill-active-label" class="font-extrabold text-amber-300">
                                اضغط على أي دولة على الخريطة لإدخال اسمها
                            </div>
                            <button id="btn-fill-hint" type="button" class="px-3 py-1.5 rounded-lg border border-amber-400/40 text-amber-300 text-xs font-bold hover:bg-amber-400/10">
                                💡 تلميح
                            </button>
                        </div>

                        <form id="fill-guess-form" class="flex gap-2">
                            <input id="fill-guess-input" type="text" placeholder="اكتب اسم الدولة بالعربية أو الإنجليزية..."
                                class="flex-1 rounded-xl bg-slate-900/80 border border-white/15 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400">
                            <button type="submit" class="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold hover:bg-emerald-400">
                                تأكيد
                            </button>
                        </form>

                        <div id="fill-suggestions-box" class="hidden flex flex-wrap gap-1.5 pt-1"></div>

                        <div id="fill-mcq-box" class="hidden grid sm:grid-cols-2 gap-2"></div>
                        <div id="fill-hint-box" role="status" aria-live="polite" class="hidden rounded-xl px-3.5 py-2.5 bg-amber-400/10 border border-amber-400/30 text-amber-200 text-xs font-semibold"></div>
                        <div id="fill-feedback-box" role="status" aria-live="polite" class="hidden rounded-xl px-3.5 py-2.5 text-sm font-bold"></div>
                    </div>
                </div>

                <!-- Searchable Name List (Drag & Drop + Tap-to-Select) + Placed List -->
                <div class="lg:col-span-4 space-y-3">
                    <div class="surface-card rounded-2xl p-4 space-y-3">
                        <h4 class="font-extrabold text-sm text-amber-300">قائمة الأسماء (سحب وإفلات أو اختيار)</h4>
                        <input id="fill-search-names" type="text" placeholder="ابحث عن اسم دولة..."
                            class="w-full rounded-xl bg-slate-900/80 border border-white/15 px-3 py-2 text-xs text-white">
                        <div id="fill-name-bank" class="max-h-56 overflow-y-auto flex flex-wrap gap-1.5"></div>
                    </div>

                    <div class="surface-card rounded-2xl p-4 space-y-2">
                        <h4 class="font-extrabold text-sm text-emerald-400">الدول الموضوعة (اضغط لإزالتها)</h4>
                        <div id="fill-placed-list" class="max-h-44 overflow-y-auto flex flex-wrap gap-1.5"></div>
                    </div>
                </div>
            </div>
        </section>

        <!-- REVISION WORKSPACE -->
        <section id="screen-revision" class="screen space-y-4">
            <div class="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 class="text-2xl font-extrabold text-rose-300">🔄 راجع أخطائي (مراجعة متباعدة)</h3>
                    <p class="text-xs text-slate-400">إجابة صحيحة واحدة لا تعني الإتقان — نرتّب الدول الأضعف أولاً.</p>
                </div>
                <div class="flex items-center gap-2">
                    <button id="btn-revision-quiz" type="button" class="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-sm font-extrabold hover:bg-amber-300">
                        اختبار المراجعة
                    </button>
                    <button id="btn-revision-fill" type="button" class="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-sm font-extrabold hover:bg-emerald-400">
                        إملاء المراجعة
                    </button>
                    <button id="btn-revision-home" type="button" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold">
                        الرئيسية
                    </button>
                </div>
            </div>

            <div id="revision-list" class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3"></div>
        </section>

        <!-- STATISTICS WORKSPACE -->
        <section id="screen-stats" class="screen space-y-4">
            <div class="surface-card rounded-2xl p-4 flex items-center justify-between">
                <div>
                    <h3 class="text-2xl font-extrabold text-amber-400">📊 لوحة الإحصائيات</h3>
                    <p class="text-xs text-slate-400">تحليل الأداء، الدقة، الإنجاز حسب القارات، والنشاط الأخير.</p>
                </div>
                <button id="btn-stats-home" type="button" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold">
                    الرئيسية
                </button>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div class="surface-card rounded-2xl p-4">
                    <div class="text-xs text-slate-400">الدول المدروسة</div>
                    <div id="stat-studied" class="text-2xl font-extrabold text-white">0</div>
                </div>
                <div class="surface-card rounded-2xl p-4">
                    <div class="text-xs text-slate-400">المتقنة</div>
                    <div id="stat-mastered" class="text-2xl font-extrabold text-emerald-400">0</div>
                </div>
                <div class="surface-card rounded-2xl p-4">
                    <div class="text-xs text-slate-400">تحتاج مراجعة</div>
                    <div id="stat-needs-rev" class="text-2xl font-extrabold text-rose-400">0</div>
                </div>
                <div class="surface-card rounded-2xl p-4">
                    <div class="text-xs text-slate-400">الدقة</div>
                    <div id="stat-accuracy" class="text-2xl font-extrabold text-amber-400">0%</div>
                </div>
            </div>

            <div class="grid lg:grid-cols-12 gap-4">
                <div class="lg:col-span-7 surface-card rounded-2xl p-4 space-y-3">
                    <h4 class="font-extrabold text-sm text-amber-300">الإنجاز حسب القارة</h4>
                    <div id="stat-continent-chart"></div>
                    <div class="flex flex-wrap gap-4 text-xs text-slate-300 pt-2">
                        <span>أقوى منطقة: <strong id="stat-strongest" class="text-emerald-400">-</strong></span>
                        <span>أضعف منطقة: <strong id="stat-weakest" class="text-rose-300">-</strong></span>
                    </div>
                </div>

                <div class="lg:col-span-5 surface-card rounded-2xl p-4 space-y-3">
                    <h4 class="font-extrabold text-sm text-emerald-400">النشاط الأخير</h4>
                    <div id="stat-recent-activity" class="space-y-2 max-h-72 overflow-y-auto text-xs"></div>
                </div>
            </div>
        </section>

    </main>

    <script defer src="https://unpkg.com/three@0.160.0/build/three.min.js"></script>
    <script defer src="https://unpkg.com/globe.gl@2.32.2/dist/globe.gl.min.js"></script>
    <script defer src="https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js"></script>
    <script type="module" src="{{ asset('js/app.js') }}"></script>
</body>
</html>