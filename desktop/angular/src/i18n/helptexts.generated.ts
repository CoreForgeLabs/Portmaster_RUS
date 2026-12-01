/* eslint-disable */
// ФАЙЛ СГЕНЕРИРОВАН: scripts/build-helptexts-ts.mjs из assets/data/helptexts/*.json.
// Руками не править. Правьте JSON (или YAML-источник en/ru) и запустите скрипт заново.
// Сгенерировано: scripts/build-helptexts-ts.mjs, языков: 22
export type HelpTextEntry = { title?: string; content?: string; url?: string; urlText?: string; nextKey?: string; [key: string]: any };
export type HelpTextsMap = { [topic: string]: HelpTextEntry };

export const HELPTEXT_LANGUAGES: string[] = ["ar","cs","de","en","es","fa","fr","hi","id","it","ja","ko","nl","pl","pt-BR","ro","ru","sv","tr","uk","vi","zh-CN"];

export const HELPTEXTS: { [lang: string]: HelpTextsMap } = {
  "ar": {
    "myKey": {
      "title": "مثال على التلميح",
      "content": "هذا محتوى منسّق بصيغة Markdown.\n\nهذه ميزة جديدة رائعة جدًا ستحبّها!\nوهي تدعم كذلك ميزات Markdown مثل:\n- القوائم المرتّبة\n- التي تحتوي على عدة عناصر\n\nوإيموجي مثل :rocket:\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "أرِني!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "مرحبًا!",
      "content": "شكرًا لتثبيتك Portmaster.\n"
    },
    "intro": {
      "title": "تلميحات Portmaster",
      "content": "افتح التلميحات لتتعرّف على طريقة عمل Portmaster.\n\nتلميحات كهذه موجودة في كل أنحاء Portmaster. وبعضها يتيح لك القيام بجولة في عنصر أو ميزة، مثل هذا:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "درع الحالة ولوحة التحكم",
      "content": "يمنحك الدرع نظرة عامة سريعة على حالة Portmaster. إذا تحوّل إلى أي لون غير الأخضر، فابحث عن إشعار يوضّح ما يجري.\n\n__انقر على الدرع لفتح لوحة التحكم.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "مراقب الشبكة",
      "content": "راقب كل ما يجري على جهازك وحقّق فيه.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "ابدأ الجولة",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "إعدادات كل تطبيق",
      "content": "اضبط إعدادات خاصة بكل تطبيق تتجاوز الإعداد الافتراضي العام.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "ابدأ الجولة",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "خريطة SPN",
      "content": "اعرض خريطة SPN واطّلع على مسار اتصالاتك.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "الإعدادات العامة",
      "content": "اضبط إعدادات Portmaster العامة.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "ابدأ الجولة",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "الحصول على المساعدة",
      "content": "أبلغ عن خطأ، أو تواصل مع فريق الدعم، أو اطّلع على وثائق Portmaster الموسّعة.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "فتح الصفحة",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "الإصدار والأدوات",
      "content": "اطّلع على إصدار Portmaster واستخدم إجراءات وأدوات خاصة.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "إيقاف مؤقت واستئناف",
      "content": "عطّل حماية Portmaster ومراقبة الشبكة مؤقتًا.\n\nاختر إيقاف SPN وحده أو تعطيل الحماية بالكامل.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "إيقاف التشغيل وإعادة التشغيل",
      "content": "أوقف Portmaster أو أعد تشغيله.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "وضع واجهة المستخدم",
      "content": "غيّر بسرعة مقدار الإعدادات والمعلومات المعروضة.\n\nالإعدادات المخفية تبقى سارية المفعول. وبعد إغلاق واجهة المستخدم يعود الوضع إلى الافتراضي.\n",
      "buttons": [
        {
          "name": "تغيير وضع واجهة المستخدم الافتراضي",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "حالة Portmaster",
      "content": "يُظهر لك هذا الدرع الحالة الحالية لـ Portmaster:\n\n- 🟢 كل شيء على ما يرام\n- 🟡 هناك خلل ما، يُرجى التحقّق\n- 🔴 حالة خطرة، تصرّف فورًا\n\nويظهر رمز اللون هذا أيضًا كجزء من الأيقونة في علبة النظام.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "تقييم الشبكة",
      "content": "تحكّم في خصوصيتك حتى عند الاتصال بشبكات جديدة.\n\nفي Portmaster تضبط إعدادات تكون فعّالة في بيئة دون أخرى، مثل السماح بالاتصالات الحساسة في المنزل وليس في المكتبة العامة.\n\nكل ما عليك فعله هو تغيير تقييم الشبكة كلما اتصلت بشبكة مختلفة.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "تقييم الشبكة: موثوقة",
      "content": "أنت تثق بأن الشبكة الحالية آمنة وتحميك.\n\nأمثلة:\n - شبكة منزلك\n - شبكة صديق موثوق\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "تقييم الشبكة: غير موثوقة",
      "content": "لا تثق بالشبكة الحالية وتتساءل إن كانت ستحافظ على أمنك وخصوصيتك.\n\nأمثلة:\n - شبكة WiFi عامة في مقهى أو مكتبة أو قطار أو فندق...\n - شبكة قريب لا يفقه كثيرًا في التقنية\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "تقييم الشبكة: خطر",
      "content": "تعتقد أن الشبكة الحالية مخترقة أو عدائية تجاهك بأي شكل.\n\nأمثلة:\n - شيء مريب يجري في شبكة منزلك\n\n<small>_ملاحظة: في تقييم «خطر» يصبح Portmaster شديد الحماية. وقد يؤدي ذلك إلى تعطّل وظائف التطبيقات أو إلى عدم صلاحيتها للاستخدام._</small>\n"
    },
    "broadcast-info": {
      "title": "إشعارات البثّ",
      "content": "إشعارات البثّ رسائل عامة ينزّلها Portmaster عند البحث عن التحديثات.\n\nثم يقرّر Portmaster محليًا أي الرسائل ينبغي عرضها.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "اعرف المزيد"
    },
    "dashboardIntro": {
      "title": "لوحة التحكم",
      "content": "تمنحك لوحة التحكم نظرة أولى على ميزات Portmaster النشطة وعلى ما يجري على جهازك.\n\nما لم يُذكر خلاف ذلك، تستند كل الرسوم البيانية والإحصاءات المعروضة إلى ما رصده Portmaster في آخر 10 دقائق وتُحدَّث كل 10 ثوانٍ.\n"
    },
    "networkMonitor": {
      "title": "نشاط الشبكة",
      "content": "راقب كل ما يجري على جهازك.\n\nاطّلع على جميع اتصالات الشبكة لكل التطبيقات والعمليات التي كانت نشطة خلال آخر 10 دقائق. انقر على أي تطبيق أو عملية لمزيد من التحقيق.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "نشاط الشبكة",
      "content": "راقب الاتصالات أثناء حدوثها. انقر على أي اتصال لعرض التفاصيل واتخاذ إجراء.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>ملخّص الحالة</b>\n<br /><br />\nللاتصالات المجمّعة شريط ملوّن يعرض العدد الإجمالي للاتصالات،\nإضافة إلى النسبة بين الاتصالات المسموح بها (الأخضر) والاتصالات المحظورة أو الفاشلة (الرمادي).\n<br /><br />\nللاتصال الواحد ثلاث حالات:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>مسموح</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>محظور</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>فاشل</b> <br />\n\nإذا كانت الدائرة ممتلئة، فإن إعداداتك _الحالية_ هي التي سمحت بالاتصال أو حظرته.<br />\nوإذا كانت الدائرة فارغة، فإن الإعدادات _السابقة_ هي التي سمحت بالاتصال أو حظرته.\nوقد تقرّر إعداداتك الحالية شيئًا مختلفًا.\n"
    },
    "globalSettings": {
      "title": "الإعدادات العامة",
      "content": "هنا يمكنك ضبط تفضيلات على مستوى النظام وتحديد قواعد افتراضية لجميع تطبيقاتك واتصالاتك.\n\nمن السهل إنشاء مجموعة قواعد عامة أكثر صرامة، ثم إنشاء استثناءات في إعدادات التطبيقات تتجاوز الإعداد الافتراضي العام.\n"
    },
    "appsTitle": {
      "title": "نظرة عامة على التطبيقات",
      "content": "تُدرج هنا كل التطبيقات أو العمليات التي رصدها Portmaster نشطة على الشبكة، ويمكن ضبطها من هنا.\n\nتُصنَّف التطبيقات ولا تظهر إلا مرة واحدة:\n\n- **نشطة:** التطبيقات النشطة حاليًا والظاهرة في مراقب الشبكة\n- **استُخدمت حديثًا:** التطبيقات التي كانت نشطة في وقت ما خلال الأسبوع الماضي\n- **عُدّلت حديثًا:** التطبيقات التي عُدّلت إعداداتها خلال الأسبوع الماضي\n- **أخرى:** جميع التطبيقات الأخرى\n"
    },
    "appSettings": {
      "title": "إعدادات التطبيق",
      "content": "هنا يمكنك ضبط إعدادات خاصة بتطبيق معيّن تتجاوز الإعدادات العامة.\n\nمن السهل إنشاء مجموعة قواعد عامة أكثر صرامة، ثم إنشاء استثناءات في إعدادات التطبيقات تتجاوز الإعداد الافتراضي العام.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "وضع العرض",
      "content": "غيّر بسرعة الإعدادات المعروضة:\n\n**عرض النشط:**<br>\nإظهار الإعدادات الخاصة بالتطبيق التي تتجاوز الإعداد الافتراضي العام فقط.\n\n**عرض الكل:**<br>\nإظهار كل الإعدادات. وتُميَّز الإعدادات الخاصة بالتطبيق التي تتجاوز الإعداد الافتراضي العام.\n"
    },
    "appSettings-QuickSettings": {
      "title": "تغيير الإعدادات الأهم بسرعة",
      "content": "__حظر الاتصالات__\n\nحدّد الإجراء الافتراضي عندما لا يسمح أي إعداد آخر باتصال صادر ولا يحظره.\n\nإذا كان ثمة إعدادات أخرى قد تتجاوز هذا الإعداد، فستنبهك نقطة صفراء بجوار المفتاح إلى الاستثناءات المحتملة.\n\n__SPN__\n\nفعّل SPN لهذا التطبيق أو عطّله بسرعة.\n\nإذا كان ثمة إعدادات أخرى قد تتجاوز هذا الإعداد، فستنبهك نقطة صفراء بجوار المفتاح إلى الاستثناءات المحتملة.\n\n__الاحتفاظ بالسجل__\n\nاحفظ الاتصالات في قاعدة بيانات (على القرص) لتتمكن من عرضها والبحث فيها لاحقًا.\n\nقد يستغرق سريان التغييرات على جميع الاتصالات بضع دقائق.\n"
    },
    "support-page-related-issues": {
      "title": "البحث المحلي في المشكلات",
      "content": "لا يُبحث في المشكلات العامة إلا محليًا، فلا تغادر أي بيانات جهازك حتى تقرّر أنت ذلك.\n\nتُنزَّل مشكلات GitHub العامة عبر نظام الدعم لدينا لتفادي التعرّض المباشر لـ GitHub.\n"
    },
    "spn": {
      "title": "شبكة Safing للخصوصية",
      "content": "شبكة Safing للخصوصية (SPN) إضافة إلى Portmaster تحمي هويتك\nوحركة مرورك على الإنترنت من الأعين المتطفّلة. وهي توزّع اتصالاتك على عدة خوادم،\nفتتيح لك الوصول إلى الإنترنت من أماكن كثيرة في آن واحد\nلإخفاء آثارك إخفاءً فعّالًا.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "اعرف المزيد"
    },
    "process-tags": {
      "title": "وسوم العمليات",
      "content": "تحمل الوسوم بيانات وصفية خاصة بالعمليات ويجمعها Portmaster. ويمكنك استخدام هذه الوسوم في البصمات لمطابقة العمليات بدقة أكبر، وهو ما يكون أصعب بكثير أو مستحيلًا بدونها."
    }
  },
  "cs": {
    "myKey": {
      "title": "Ukázka nápovědy",
      "content": "Toto je obsah formátovaný v Markdownu.\n\nToto je skvělá nová funkce, kterou si zamilujete!\nPodporuje dokonce funkce markdownu, jako jsou:\n- číslované seznamy\n- s více položkami\n\nA emoji :rocket:\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Ukaž mi to!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Ahoj!",
      "content": "Děkujeme, že jste si nainstalovali Portmaster.\n"
    },
    "intro": {
      "title": "Tipy Portmasteru",
      "content": "Otevřete tipy a zjistěte, jak Portmaster funguje.\n\nTipy, jako je tento, najdete po celém Portmasteru. U některých tipů si můžete projít prvek nebo funkci, jako je tato:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Štít stavu a panel",
      "content": "Štít vám dává přehled o stavu Portmasteru. Pokud změní barvu na jinou než zelenou, hledejte oznámení, které říká, co se děje.\n\n__Kliknutím na štít otevřete panel.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Monitor sítě",
      "content": "Dohlížejte na vše, co se ve vašem zařízení děje, a zkoumejte to.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Take the tour",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Nastavení pro aplikace",
      "content": "Nakonfigurujte nastavení jednotlivých aplikací, která přepíší globální výchozí hodnoty.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Take the tour",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "Mapa SPN",
      "content": "Zobrazte mapu SPN a podívejte se, jak jsou vaše připojení směrována.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Globální nastavení",
      "content": "Nakonfigurujte globální nastavení Portmasteru.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Take the tour",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Získat pomoc",
      "content": "Nahlaste chybu, kontaktujte podporu nebo si prohlédněte rozšířenou dokumentaci Portmasteru.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Open Page",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Verze a nástroje",
      "content": "Zobrazte verzi Portmasteru a používejte speciální akce a nástroje.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Pozastavit a obnovit",
      "content": "Dočasně vypněte ochranu a monitorování sítě Portmasteru.\n\nZvolte, zda pozastavit pouze SPN, nebo zcela vypnout veškerou ochranu.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Vypnout a restartovat",
      "content": "Vypněte nebo restartujte Portmaster.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Režim rozhraní",
      "content": "Rychle změňte množství zobrazených nastavení a informací.\n\nSkrytá nastavení jsou stále aktivní. Po zavření uživatelského rozhraní se vrátí na výchozí hodnoty.\n",
      "buttons": [
        {
          "name": "Change Default UI Mode",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Stav Portmasteru",
      "content": "Tento štít vám ukazuje aktuální stav Portmasteru:\n\n- 🟢 vše je v pořádku\n- 🟡 něco není v pořádku, prosím prošetřete to\n- 🔴 nebezpečný stav, reagujte okamžitě\n\nTento barevný kód se zobrazuje také jako součást ikony v systémové liště.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Hodnocení sítě",
      "content": "Kontrolujte své soukromí i při připojování k novým sítím.\n\nV Portmasteru nastavíte, aby byla nastavení aktivní v jednom prostředí a ne v jiném, například povolíte citlivá připojení doma, ale ne ve veřejné knihovně.\n\nJediné, co musíte udělat, je změnit hodnocení sítě vždy, když se připojíte k jiné síti.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Hodnocení sítě: Důvěryhodná",
      "content": "Věříte, že aktuální síť je zabezpečená a chrání vás.\n\nPříklady:\n - vaše domácí síť\n - síť důvěryhodného přítele\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Hodnocení sítě: Nedůvěryhodná",
      "content": "Nedůvěřujete aktuální síti a pochybujete, zda vás udrží v bezpečí a soukromí.\n\nPříklady:\n - veřejná Wi-Fi v kavárně, knihovně, vlaku, hotelu, ...\n - síť technicky nezdatného příbuzného\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Hodnocení sítě: Nebezpečí",
      "content": "Myslíte si, že aktuální síť je napadená nebo je vůči vám jinak nepřátelská.\n\nPříklady:\n - ve vaší domácí síti se děje něco podezřelého\n\n<small>_Poznámka: při hodnocení \"Nebezpečí\" bude Portmaster velmi ochranářský. Může to narušit funkčnost aplikací nebo je učinit nepoužitelnými._</small>\n"
    },
    "broadcast-info": {
      "title": "Vysílaná oznámení",
      "content": "Vysílaná oznámení jsou veřejné zprávy, které Portmaster stahuje při kontrole aktualizací.\n\nPortmaster pak lokálně rozhodne, které zprávy se mají zobrazit.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Zjistit více"
    },
    "dashboardIntro": {
      "title": "Panel",
      "content": "Panel vám poskytne první přehled o aktivních funkcích Portmasteru a o tom, co se ve vašem zařízení děje.\n\nPokud není uvedeno jinak, všechny zobrazené grafy a statistiky vycházejí z toho, co Portmaster za posledních 10 minut zaznamenal, a obnovují se každých 10 sekund.\n"
    },
    "networkMonitor": {
      "title": "Síťová aktivita",
      "content": "Dohlížejte na vše, co se ve vašem zařízení děje.\n\nProhlédněte si všechna síťová připojení všech aplikací a procesů, které byly aktivní za posledních 10 minut. Kliknutím na libovolnou aplikaci nebo proces zjistíte další podrobnosti.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Síťová aktivita",
      "content": "Sledujte připojení v reálném čase. Kliknutím na libovolné připojení zobrazíte podrobnosti a můžete zasáhnout.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Souhrn stavu</b>\n<br /><br />\nSeskupená připojení mají barevný pruh zobrazující celkový počet připojení,\nstejně jako procento mezi povolenými (zelená) a zablokovanými/neúspěšnými připojeními (šedá).\n<br /><br />\nJednotlivé připojení má tři stavy:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Povoleno</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Zablokováno</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Neúspěšné</b> <br />\n\nPokud je kruh plný, vaše _aktuální_ nastavení připojení povolila nebo zablokovala.<br />\nPokud je kruh prázdný, _předchozí_ nastavení připojení povolila nebo zablokovala.\nVaše aktuální nastavení se mohou rozhodnout jinak.\n"
    },
    "globalSettings": {
      "title": "Globální nastavení",
      "content": "Zde můžete nastavit celosystémové předvolby a nakonfigurovat výchozí pravidla pro všechny své aplikace a připojení.\n\nJe snadné vytvořit přísnější globální sadu pravidel a poté v nastavení aplikací vytvořit výjimky, které přepíší globální výchozí hodnoty.\n"
    },
    "appsTitle": {
      "title": "Přehled aplikací",
      "content": "Všechny aplikace nebo procesy, které Portmaster viděl aktivní v síti, jsou zde uvedeny a lze je zde konfigurovat.\n\nAplikace jsou rozděleny do kategorií a objevují se pouze jednou:\n\n- **Aktivní:** aplikace, které jsou právě aktivní a viditelné v monitoru sítě\n- **Nedávno použité:** aplikace, které byly aktivní někdy během posledního týdne\n- **Nedávno upravené:** aplikace, jejichž nastavení byla upravena během posledního týdne\n- **Ostatní:** všechny ostatní aplikace\n"
    },
    "appSettings": {
      "title": "Nastavení aplikace",
      "content": "Zde můžete nakonfigurovat nastavení specifická pro aplikaci, která přepíší globální nastavení.\n\nJe snadné vytvořit přísnější globální sadu pravidel a poté v nastavení aplikací vytvořit výjimky, které přepíší globální výchozí hodnoty.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Režim zobrazení",
      "content": "Rychle změňte, která nastavení se zobrazují:\n\n**Zobrazit aktivní:**<br>\nZobrazujte pouze nastavení specifická pro aplikaci, která přepisují globální výchozí hodnoty.\n\n**Zobrazit vše:**<br>\nZobrazit všechna nastavení. Nastavení specifická pro aplikaci, která přepisují globální výchozí hodnoty, jsou zvýrazněna.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Rychlá změna nejdůležitějších nastavení",
      "content": "__Blokovat připojení__\n\nNastavte výchozí akci pro případ, kdy nic jiného odchozí připojení nepovolí ani nezablokuje.\n\nPokud to mohou přepsat jiná nastavení, žlutá tečka vedle přepínače vás informuje o možných výjimkách.\n\n__SPN__\n\nRychle zapněte nebo vypněte SPN pro tuto aplikaci.\n\nPokud to mohou přepsat jiná nastavení, žlutá tečka vedle přepínače vás informuje o možných výjimkách.\n\n__Zachovat historii__\n\nUkládejte připojení do databáze (na disk), abyste si je mohli později prohlížet a prohledávat.\n\nPoužití změn na všechna připojení může trvat několik minut.\n"
    },
    "support-page-related-issues": {
      "title": "Lokální hledání problémů",
      "content": "Veřejné problémy se prohledávají pouze lokálně, takže z vašeho zařízení neodcházejí žádná data, dokud se tak sami nerozhodnete.\n\nVeřejné problémy z GitHubu se stahují prostřednictvím našeho systému podpory, aby se zabránilo vystavení GitHubu.\n"
    },
    "spn": {
      "title": "Safing Privacy Network",
      "content": "Safing Privacy Network (SPN) je doplněk Portmasteru, který chrání vaši identitu\na internetový provoz před zvědavými pohledy. Rozkládá vaše připojení na více serverů,\ntakže máte přístup k internetu z mnoha míst najednou a můžete účinně skrýt\nsvé stopy.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Zjistit více"
    },
    "process-tags": {
      "title": "Štítky procesů",
      "content": "Štítky obsahují speciální metadata procesů a shromažďuje je Portmaster. Tyto štítky můžete použít v otiscích (fingerprint) k lepšímu párování procesů, což by jinak bylo mnohem obtížnější nebo nemožné správně spárovat."
    }
  },
  "de": {
    "myKey": {
      "title": "Tipp-Beispiel",
      "content": "Dies ist der Inhalt im Markdown-Format.\n\nDies ist eine supercoole neue Funktion, die du lieben wirst!\nSie unterstützt sogar Markdown-Funktionen wie:\n- geordnete Listen\n- mit mehreren Einträgen\n\nUnd :rocket:-Emojis\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Zeig es mir!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Hallo!",
      "content": "Danke, dass du den Portmaster installiert hast.\n"
    },
    "intro": {
      "title": "Portmaster-Tipps",
      "content": "Öffne die Tipps, um zu erfahren, wie der Portmaster funktioniert.\n\nTipps wie dieser finden sich überall im Portmaster. Mit manchen Tipps kannst du ein Element oder eine Funktion erkunden, so wie hier:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Status-Schild & Dashboard",
      "content": "Das Schild gibt dir einen Überblick über den Status des Portmasters. Nimmt es eine andere Farbe als Grün an, achte auf eine Benachrichtigung, die dir erklärt, was los ist.\n\n__Klicke auf das Schild, um das Dashboard zu öffnen.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Netzwerkmonitor",
      "content": "Überwache und untersuche alles, was auf deinem Gerät passiert.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Tour starten",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Einstellungen pro App",
      "content": "Konfiguriere Einstellungen pro App, die die globalen Standardwerte überschreiben.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Tour starten",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "SPN-Karte",
      "content": "Sieh dir die SPN-Karte an und verfolge, wie deine Verbindungen geroutet werden.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Globale Einstellungen",
      "content": "Konfiguriere die globalen Einstellungen des Portmasters.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Tour starten",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Hilfe erhalten",
      "content": "Melde einen Fehler, kontaktiere den Support oder sieh dir die ausführliche Portmaster-Dokumentation an.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Seite öffnen",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Version und Werkzeuge",
      "content": "Sieh dir die Version des Portmasters an und nutze besondere Aktionen und Werkzeuge.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Pausieren und Fortsetzen",
      "content": "Deaktiviere vorübergehend den Schutz und die Netzwerküberwachung des Portmasters.\n\nEntscheide dich, nur das SPN zu pausieren oder den gesamten Schutz vollständig zu deaktivieren.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Beenden und neu starten",
      "content": "Beende den Portmaster oder starte ihn neu.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "UI-Modus",
      "content": "Ändere schnell, wie viele Einstellungen und Informationen angezeigt werden.\n\nAusgeblendete Einstellungen gelten weiterhin. Nach dem Schließen der Oberfläche wird wieder der Standard verwendet.\n",
      "buttons": [
        {
          "name": "Standard-UI-Modus ändern",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Portmaster-Status",
      "content": "Dieses Schild zeigt dir den aktuellen Zustand des Portmasters:\n\n- 🟢 alles in Ordnung\n- 🟡 etwas stimmt nicht, bitte untersuchen\n- 🔴 gefährlicher Zustand, sofort reagieren\n\nDieser Farbcode wird auch im Symbol im Infobereich der Taskleiste angezeigt.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Netzwerkbewertung",
      "content": "Kontrolliere deine Privatsphäre auch dann, wenn du dich mit neuen Netzwerken verbindest.\n\nIm Portmaster legst du Einstellungen fest, die in einer Umgebung gelten, in einer anderen aber nicht – zum Beispiel sensible Verbindungen zu Hause erlauben, in der öffentlichen Bibliothek aber nicht.\n\nDu musst nur die Netzwerkbewertung ändern, wenn du dich mit einem anderen Netzwerk verbindest.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Netzwerkbewertung: Vertrauenswürdig",
      "content": "Du vertraust darauf, dass das aktuelle Netzwerk sicher ist und dich schützt.\n\nBeispiele:\n - dein Heimnetzwerk\n - das Netzwerk eines vertrauenswürdigen Freundes\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Netzwerkbewertung: Nicht vertrauenswürdig",
      "content": "Du vertraust dem aktuellen Netzwerk nicht und bezweifelst, dass es deine Sicherheit und Privatsphäre wahrt.\n\nBeispiele:\n - öffentliches WLAN in einem Café, einer Bibliothek, einem Zug, einem Hotel …\n - das Netzwerk eines technisch wenig versierten Verwandten\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Netzwerkbewertung: Gefahr",
      "content": "Du gehst davon aus, dass das aktuelle Netzwerk gehackt oder dir anderweitig feindlich gesinnt ist.\n\nBeispiele:\n - in deinem Heimnetzwerk gehen verdächtige Dinge vor sich\n\n<small>_Hinweis: Bei der Bewertung „Gefahr“ wird der Portmaster sehr beschützend. Das kann die Funktionalität von Apps beeinträchtigen oder sie unbrauchbar machen._</small>\n"
    },
    "broadcast-info": {
      "title": "Broadcast-Benachrichtigungen",
      "content": "Broadcast-Benachrichtigungen sind öffentliche Nachrichten, die der Portmaster bei der Suche nach Updates herunterlädt.\n\nAnschließend entscheidet der Portmaster lokal, welche Nachrichten angezeigt werden.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Mehr erfahren"
    },
    "dashboardIntro": {
      "title": "Dashboard",
      "content": "Das Dashboard gibt dir einen ersten Überblick über die aktiven Funktionen des Portmasters und darüber, was auf deinem Gerät passiert.\n\nSofern nicht anders angegeben, beruhen alle angezeigten Grafiken und Statistiken auf den letzten 10 Minuten und werden alle 10 Sekunden aktualisiert.\n"
    },
    "networkMonitor": {
      "title": "Netzwerkaktivität",
      "content": "Überwache alles, was auf deinem Gerät passiert.\n\nSieh dir alle Netzwerkverbindungen aller Anwendungen und Prozesse an, die in den letzten 10 Minuten aktiv waren. Klicke auf eine App oder einen Prozess, um mehr zu erfahren.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Netzwerkaktivität",
      "content": "Überwache Verbindungen, während sie entstehen. Klicke auf eine Verbindung, um Details zu sehen und zu handeln.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Statusübersicht</b>\n<br /><br />\nGruppierte Verbindungen haben einen farbigen Balken, der die Gesamtzahl der Verbindungen zeigt,\nsowie den Anteil der erlaubten (grün) und der blockierten/fehlgeschlagenen (grau) Verbindungen.\n<br /><br />\nEine einzelne Verbindung hat drei Zustände:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Erlaubt</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Blockiert</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Fehlgeschlagen</b> <br />\n\nIst der Kreis gefüllt, haben deine _aktuellen_ Einstellungen die Verbindung erlaubt oder blockiert.<br />\nIst der Kreis leer, haben _frühere_ Einstellungen die Verbindung erlaubt oder blockiert.\nDeine aktuellen Einstellungen könnten anders entscheiden.\n"
    },
    "globalSettings": {
      "title": "Globale Einstellungen",
      "content": "Hier kannst du systemweite Voreinstellungen festlegen und Standardregeln für alle deine Apps und Verbindungen konfigurieren.\n\nEs ist einfach, ein strengeres globales Regelwerk zu erstellen und dann in den App-Einstellungen Ausnahmen zu definieren, die den globalen Standard überschreiben.\n"
    },
    "appsTitle": {
      "title": "Anwendungsübersicht",
      "content": "Alle Anwendungen oder Prozesse, die der Portmaster im Netzwerk aktiv gesehen hat, werden hier aufgelistet und können konfiguriert werden.\n\nApps werden gruppiert und erscheinen nur einmal:\n\n- **Aktiv:** Apps, die gerade aktiv und im Netzwerkmonitor sichtbar sind\n- **Zuletzt verwendet:** Apps, die in der letzten Woche aktiv waren\n- **Zuletzt bearbeitet:** Apps, deren Einstellungen in der letzten Woche geändert wurden\n- **Andere:** alle übrigen Apps\n"
    },
    "appSettings": {
      "title": "App-Einstellungen",
      "content": "Hier kannst du App-spezifische Einstellungen konfigurieren, die die globalen Einstellungen überschreiben.\n\nEs ist einfach, ein strengeres globales Regelwerk zu erstellen und dann in den App-Einstellungen Ausnahmen zu definieren, die den globalen Standard überschreiben.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Anzeigemodus",
      "content": "Ändere schnell, welche Einstellungen angezeigt werden:\n\n**Aktive anzeigen:**<br>\nNur App-spezifische Einstellungen anzeigen, die den globalen Standard überschreiben.\n\n**Alle anzeigen:**<br>\nAlle Einstellungen anzeigen. App-spezifische Einstellungen, die den globalen Standard überschreiben, sind hervorgehoben.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Die wichtigsten Einstellungen schnell ändern",
      "content": "__Verbindungen blockieren__\n\nLege die Standardaktion fest, wenn nichts anderes eine ausgehende Verbindung erlaubt oder blockiert.\n\nWenn andere Einstellungen dies überschreiben könnten, informiert dich ein gelber Punkt neben dem Schalter über mögliche Ausnahmen.\n\n__SPN__\n\nAktiviere oder deaktiviere das SPN schnell für diese App.\n\nWenn andere Einstellungen dies überschreiben könnten, informiert dich ein gelber Punkt neben dem Schalter über mögliche Ausnahmen.\n\n__Verlauf behalten__\n\nSpeichere Verbindungen in einer Datenbank (auf der Festplatte), um sie später anzusehen und zu durchsuchen.\n\nÄnderungen können einige Minuten dauern, bis sie auf alle Verbindungen angewendet sind.\n"
    },
    "support-page-related-issues": {
      "title": "Lokale Problemsuche",
      "content": "Öffentliche Issues werden nur lokal durchsucht, sodass keine Daten dein Gerät verlassen, bis du es entscheidest.\n\nDie öffentlichen GitHub-Issues werden über unser Supportsystem heruntergeladen, um eine direkte Verbindung zu GitHub zu vermeiden.\n"
    },
    "spn": {
      "title": "Safing Privacy Network",
      "content": "Das Safing Privacy Network (SPN) ist ein Portmaster-Add-on, das deine Identität\nund deinen Internetverkehr vor neugierigen Blicken schützt. Es verteilt deine Verbindungen auf mehrere Server\nund lässt dich so von vielen Orten gleichzeitig auf das Internet zugreifen, um deine\nSpuren wirksam zu verwischen.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Mehr erfahren"
    },
    "process-tags": {
      "title": "Prozess-Tags",
      "content": "Tags enthalten besondere Metadaten von Prozessen und werden vom Portmaster gesammelt. Du kannst diese Tags in Fingerabdrücken verwenden, um Prozesse besser zu erkennen, was sonst deutlich schwieriger oder unmöglich wäre."
    }
  },
  "en": {
    "myKey": {
      "title": "Tipup Example",
      "content": "This is the Markdown formatted content.\n\nThis is a super cool, new feature that you will love!\nIt even supports markdown features like:\n- order lists\n- with multiple items\n\nAnd :rocket: emojis\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Show me!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Hey there!",
      "content": "Thanks for installing the Portmaster.\n"
    },
    "intro": {
      "title": "Portmaster Tips",
      "content": "Open tips to learn how the Portmaster work.\n\nTips like this one are found throughout the Portmaster. With some tips you can tour an element or a feature, like this:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Status Shield & Dashboard",
      "content": "The shield gives you a high level overview of Portmaster's status. If turns any other color than green, look for a notification that tells you what is going on.\n\n__Click the shield in order to open the dashboard.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Network Monitor",
      "content": "Oversee and investigate everything happening on your device.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Take the tour",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Per-App Settings",
      "content": "Configure per-app settings which override the global default.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Take the tour",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "SPN Map",
      "content": "View the SPN map and see how your connections are routed.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Global Settings",
      "content": "Configure global Portmaster settings.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Take the tour",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Get Help",
      "content": "Report a bug, contact support or view the extended Portmaster docs.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Open Page",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Version and Tools",
      "content": "View the Portmaster's version and use special actions and tools.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Pause and Resume",
      "content": "Temporarily disable Portmaster's protection and network monitoring.\n\nChoose to pause SPN only or disable all protection completely.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Shutdown and Restart",
      "content": "Shutdown or Restart Portmaster.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "UI Mode",
      "content": "Quickly change the amount of settings and information shown.\n\nHidden settings are still in effect. After closing the User Interface it changes back to the default.\n",
      "buttons": [
        {
          "name": "Change Default UI Mode",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Portmaster Status",
      "content": "This shield shows you the current state of the Portmaster:\n\n- 🟢 all is well\n- 🟡 something is off, please investigate\n- 🔴 dangerous condition, respond immediately\n\nThis color code is also displayed as part of the icon in the system tray.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Network Rating",
      "content": "Control your privacy even when connecting to new networks.\n\nIn the Portmaster you configure settings to be active in one environment but not in the other, like allowing sensitive connections at home but not at the public library.\n\nThe only thing you have to do is to change the network rating whenever you connect to a different network.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Network Rating: Trusted",
      "content": "You trust the current network to be secure and protect you.\n\nExamples:\n - your home network\n - network of a trusted friends\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Network Rating: Untrusted",
      "content": "You do not trust the current network and question if it will keep you secure and private.\n\nExamples:\n - public WiFi of a coffeeshop, a library, a train, a hotel, ...\n - network of a non-tech-savvy relative\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Network Rating: Danger",
      "content": "You think that the current network is hacked or otherwise hostile towards you.\n\nExamples:\n - something suspicious is going on in your home network\n\n<small>_Note: In the \"Danger\" rating the Portmaster will become very protective. This might break functionality of apps or render them useless._</small>\n"
    },
    "broadcast-info": {
      "title": "Broadcast Notifications",
      "content": "Broadcast Notifications are public messages downloaded by the Portmaster when checking for updates.\n\nThe Portmaster then locally decides which messages should be displayed.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Learn More"
    },
    "dashboardIntro": {
      "title": "Dashboard",
      "content": "The Dashboard gives you a first overview of Portmaster's active features and what is happening on your device.\n\nUnless noted otherwise, all graphs and statistics shown are based on what Portmaster has seen in the last 10 minutes and are refreshed every 10 seconds.\n"
    },
    "networkMonitor": {
      "title": "Network Activity",
      "content": "Oversee everything happening on your device.\n\nLook at all network connections of all applications and processes that were active in the last 10 minutes. Click on any app or process to investigate further.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Network Activity",
      "content": "Monitor connections as they happen. Click on any connection to view details and to take action.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Status Summary</b>\n<br /><br />\nGrouped connections have a colored bar showing the total amount of connections,\nas well as the percentage between allowed (green) and blocked/failed connections (grey).\n<br /><br />\nAn individual connection has three states:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Allowed</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Blocked</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Failed</b> <br />\n\nIf the circle is full, your _current_ settings allowed or blocked the connection.<br />\nIf the circle is empty, _previous_ settings allowed or blocked the connection.\nYour current settings could decide differently.\n"
    },
    "globalSettings": {
      "title": "Global Settings",
      "content": "Here you can set system-wide preferences and configure default rules for all your apps and connections.\n\nIt is easy to create a stricter global ruleset and then create exceptions in the app settings, which override the global default.\n"
    },
    "appsTitle": {
      "title": "Application Overview",
      "content": "All applications or processes that the Portmaster saw being active on the network are listed and can be configured here.\n\nApps are categorized and only appear once:\n\n- **Active:** apps that are currently active and visible in the Network Monitor\n- **Recently Used:** apps that were active some time within the last week\n- **Recently Edited:** apps whose settings were edited within the last week\n- **Other:** all other apps\n"
    },
    "appSettings": {
      "title": "App Settings",
      "content": "Here you can configure app-specific settings which override the global settings.\n\nIt is easy to create a stricter global ruleset and then create exceptions in the app settings, which override the global default.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Display Mode",
      "content": "Quickly change what settings are displayed:\n\n**View Active:**<br>\nOnly show app-specific settings which override the global default.\n\n**View All:**<br>\nShow all settings. App-specific settings which override the global default are highlighted.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Quickly Change the Most Important Settings",
      "content": "__Block Connections__\n\nSet the default action for when nothing else allows or blocks an outgoing connection.\n\nWhen other settings might overwrite this, a yellow dot next to the toggle will inform you of possible exceptions.\n\n__SPN__\n\nQuickly enable or disable SPN for this app.\n\nWhen other settings might overwrite this, a yellow dot next to the toggle will inform you of possible exceptions.\n\n__Keep History__\n\nSave connections in a database (on disk) in order to view and search them later.\n\nChanges might take a couple minutes to apply to all connections.\n"
    },
    "support-page-related-issues": {
      "title": "Local Issue Search",
      "content": "Public issues are only searched for locally so no data leaves your device until you decide so.\n\nThe public GitHub issues are downloaded via our support system to prevent exposure to GitHub.\n"
    },
    "spn": {
      "title": "Safing Privacy Network",
      "content": "The Safing Privacy Network (SPN) is a Portmaster Add-On that protects your identity\nand Internet traffic from prying eyes. It spreads your connections over multiple server,\nletting you access the Internet from many places at once in order to effectively hide\nyour tracks.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Learn More"
    },
    "process-tags": {
      "title": "Process Tags",
      "content": "Tags holds special metadata of processes and are gathered by Portmaster. You can use these tags in fingerprints to better match processes, which would otherwise be a lot more difficult or impossible to match correctly."
    }
  },
  "es": {
    "myKey": {
      "title": "Ejemplo de consejo",
      "content": "Este es el contenido con formato Markdown.\n\n¡Esta es una función nueva y genial que te encantará!\nIncluso admite funciones de Markdown como:\n- listas ordenadas\n- con varios elementos\n\nY emojis :rocket:\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "¡Muéstramelo!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "¡Hola!",
      "content": "Gracias por instalar Portmaster.\n"
    },
    "intro": {
      "title": "Consejos de Portmaster",
      "content": "Abre los consejos para aprender cómo funciona Portmaster.\n\nEncontrarás consejos como este por todo Portmaster. Con algunos consejos puedes recorrer un elemento o una función, así:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Escudo de estado y panel",
      "content": "El escudo te ofrece una visión general del estado de Portmaster. Si toma cualquier color que no sea verde, busca una notificación que te indique qué ocurre.\n\n__Haz clic en el escudo para abrir el panel.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Monitor de red",
      "content": "Supervisa e investiga todo lo que ocurre en tu dispositivo.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Hacer el recorrido",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Ajustes por aplicación",
      "content": "Configura ajustes por aplicación que sustituyen a los valores globales predeterminados.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Hacer el recorrido",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "Mapa del SPN",
      "content": "Consulta el mapa del SPN y descubre cómo se enrutan tus conexiones.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Ajustes globales",
      "content": "Configura los ajustes globales de Portmaster.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Hacer el recorrido",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Obtener ayuda",
      "content": "Informa de un error, contacta con el soporte o consulta la documentación ampliada de Portmaster.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Abrir página",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Versión y herramientas",
      "content": "Consulta la versión de Portmaster y utiliza acciones y herramientas especiales.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Pausar y reanudar",
      "content": "Desactiva temporalmente la protección y la supervisión de red de Portmaster.\n\nElige pausar solo el SPN o desactivar por completo toda la protección.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Apagar y reiniciar",
      "content": "Apaga o reinicia Portmaster.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Modo de la interfaz",
      "content": "Cambia rápidamente la cantidad de ajustes e información que se muestran.\n\nLos ajustes ocultos siguen activos. Al cerrar la interfaz se vuelve al modo predeterminado.\n",
      "buttons": [
        {
          "name": "Cambiar modo de interfaz predeterminado",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Estado de Portmaster",
      "content": "Este escudo te muestra el estado actual de Portmaster:\n\n- 🟢 todo va bien\n- 🟡 algo no va bien, investígalo por favor\n- 🔴 situación peligrosa, actúa de inmediato\n\nEste código de colores también se muestra en el icono de la bandeja del sistema.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Valoración de la red",
      "content": "Controla tu privacidad incluso cuando te conectas a redes nuevas.\n\nEn Portmaster configuras ajustes para que estén activos en un entorno pero no en otro; por ejemplo, permitir conexiones sensibles en casa pero no en la biblioteca pública.\n\nLo único que tienes que hacer es cambiar la valoración de la red cada vez que te conectes a una red distinta.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Valoración de la red: de confianza",
      "content": "Confías en que la red actual es segura y te protege.\n\nEjemplos:\n - tu red doméstica\n - la red de un amigo de confianza\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Valoración de la red: no confiable",
      "content": "No confías en la red actual y dudas que mantenga tu seguridad y tu privacidad.\n\nEjemplos:\n - el wifi público de una cafetería, una biblioteca, un tren, un hotel…\n - la red de un familiar con pocos conocimientos técnicos\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Valoración de la red: peligro",
      "content": "Crees que la red actual ha sido comprometida o es de algún modo hostil contigo.\n\nEjemplos:\n - en tu red doméstica ocurre algo sospechoso\n\n<small>_Nota: con la valoración «peligro» Portmaster se vuelve muy protector. Esto puede afectar al funcionamiento de las aplicaciones o dejarlas inutilizables._</small>\n"
    },
    "broadcast-info": {
      "title": "Notificaciones de difusión",
      "content": "Las notificaciones de difusión son mensajes públicos que Portmaster descarga al buscar actualizaciones.\n\nDespués, Portmaster decide localmente qué mensajes deben mostrarse.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Más información"
    },
    "dashboardIntro": {
      "title": "Panel",
      "content": "El panel te ofrece una primera visión general de las funciones activas de Portmaster y de lo que ocurre en tu dispositivo.\n\nSalvo que se indique lo contrario, todos los gráficos y estadísticas mostrados se basan en los últimos 10 minutos y se actualizan cada 10 segundos.\n"
    },
    "networkMonitor": {
      "title": "Actividad de red",
      "content": "Supervisa todo lo que ocurre en tu dispositivo.\n\nConsulta todas las conexiones de red de las aplicaciones y procesos que estuvieron activos en los últimos 10 minutos. Haz clic en cualquier aplicación o proceso para investigar más a fondo.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Actividad de red",
      "content": "Supervisa las conexiones a medida que se producen. Haz clic en cualquier conexión para ver los detalles y actuar.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Resumen del estado</b>\n<br /><br />\nLas conexiones agrupadas tienen una barra de color que muestra la cantidad total de conexiones,\nasí como el porcentaje entre las conexiones permitidas (verde) y las bloqueadas o fallidas (gris).\n<br /><br />\nUna conexión individual tiene tres estados:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Permitida</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Bloqueada</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Fallida</b> <br />\n\nSi el círculo está lleno, tus ajustes _actuales_ permitieron o bloquearon la conexión.<br />\nSi el círculo está vacío, unos ajustes _anteriores_ permitieron o bloquearon la conexión.\nTus ajustes actuales podrían decidir de otra manera.\n"
    },
    "globalSettings": {
      "title": "Ajustes globales",
      "content": "Aquí puedes establecer preferencias para todo el sistema y configurar reglas predeterminadas para todas tus aplicaciones y conexiones.\n\nEs fácil crear un conjunto de reglas global más estricto y luego crear excepciones en los ajustes de cada aplicación, que sustituyen a los valores globales predeterminados.\n"
    },
    "appsTitle": {
      "title": "Resumen de aplicaciones",
      "content": "Aquí se enumeran todas las aplicaciones o procesos que Portmaster ha visto activos en la red, y puedes configurarlos.\n\nLas aplicaciones se clasifican por categorías y solo aparecen una vez:\n\n- **Activas:** aplicaciones que están activas ahora y se ven en el monitor de red\n- **Usadas recientemente:** aplicaciones que estuvieron activas en algún momento de la última semana\n- **Editadas recientemente:** aplicaciones cuyos ajustes se modificaron en la última semana\n- **Otras:** todas las demás aplicaciones\n"
    },
    "appSettings": {
      "title": "Ajustes de la aplicación",
      "content": "Aquí puedes configurar ajustes específicos de la aplicación que sustituyen a los ajustes globales.\n\nEs fácil crear un conjunto de reglas global más estricto y luego crear excepciones en los ajustes de la aplicación, que sustituyen a los valores globales predeterminados.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Modo de visualización",
      "content": "Cambia rápidamente qué ajustes se muestran:\n\n**Ver activos:**<br>\nMostrar solo los ajustes específicos de la aplicación que sustituyen a los valores globales predeterminados.\n\n**Ver todos:**<br>\nMostrar todos los ajustes. Los ajustes específicos de la aplicación que sustituyen a los valores globales predeterminados aparecen resaltados.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Cambiar rápidamente los ajustes más importantes",
      "content": "__Bloquear conexiones__\n\nDefine la acción predeterminada para cuando nada más permita o bloquee una conexión saliente.\n\nCuando otros ajustes puedan sobrescribirlo, un punto amarillo junto al interruptor te informará de posibles excepciones.\n\n__SPN__\n\nActiva o desactiva rápidamente el SPN para esta aplicación.\n\nCuando otros ajustes puedan sobrescribirlo, un punto amarillo junto al interruptor te informará de posibles excepciones.\n\n__Conservar historial__\n\nGuarda las conexiones en una base de datos (en el disco) para poder verlas y buscarlas más adelante.\n\nLos cambios pueden tardar un par de minutos en aplicarse a todas las conexiones.\n"
    },
    "support-page-related-issues": {
      "title": "Búsqueda local de problemas",
      "content": "Los problemas públicos solo se buscan localmente, así que ningún dato sale de tu dispositivo hasta que tú lo decidas.\n\nLos problemas públicos de GitHub se descargan a través de nuestro sistema de soporte para evitar exponerte a GitHub.\n"
    },
    "spn": {
      "title": "Safing Privacy Network",
      "content": "Safing Privacy Network (SPN) es un complemento de Portmaster que protege tu identidad\ny tu tráfico de Internet de miradas indiscretas. Reparte tus conexiones entre varios servidores,\nlo que te permite acceder a Internet desde muchos lugares a la vez para ocultar\neficazmente tu rastro.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Más información"
    },
    "process-tags": {
      "title": "Etiquetas de procesos",
      "content": "Las etiquetas contienen metadatos especiales de los procesos y las recopila Portmaster. Puedes usar estas etiquetas en las huellas para identificar mejor los procesos, algo que de otro modo sería mucho más difícil o imposible de hacer correctamente."
    }
  },
  "fa": {
    "myKey": {
      "title": "نمونهٔ راهنما",
      "content": "این محتوای قالب‌بندی‌شده با Markdown است.\n\nاین یک قابلیت تازهٔ بی‌نظیر است که عاشقش خواهید شد!\nحتی از قابلیت‌های Markdown هم پشتیبانی می‌کند، مثل:\n- فهرست‌های شماره‌دار\n- با چندین مورد\n\nو ایموجی‌هایی مثل :rocket:\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "نشانم بده!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "سلام!",
      "content": "از اینکه Portmaster را نصب کردید سپاسگزاریم.\n"
    },
    "intro": {
      "title": "راهنمایی‌های Portmaster",
      "content": "راهنمایی‌ها را باز کنید تا با نحوهٔ کار Portmaster آشنا شوید.\n\nراهنمایی‌هایی مثل این در سراسر Portmaster پیدا می‌شوند. با برخی از آن‌ها می‌توانید درون یک عنصر یا قابلیت گشتی بزنید، مثل این:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "سپر وضعیت و داشبورد",
      "content": "سپر نمای کلی سطح‌بالایی از وضعیت Portmaster به شما می‌دهد. اگر رنگش به جز سبز شد، به دنبال اعلانی بگردید که توضیح می‌دهد چه خبر است.\n\n__برای باز کردن داشبورد روی سپر کلیک کنید.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "پایشگر شبکه",
      "content": "همهٔ اتفاقات دستگاهتان را زیر نظر بگیرید و بررسی کنید.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "شروع گشت",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "تنظیمات هر برنامه",
      "content": "تنظیمات مخصوص هر برنامه را پیکربندی کنید که بر پیش‌فرض سراسری اولویت دارد.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "شروع گشت",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "نقشهٔ SPN",
      "content": "نقشهٔ SPN را ببینید و مشاهده کنید که اتصال‌هایتان از چه مسیری می‌گذرند.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "تنظیمات سراسری",
      "content": "تنظیمات سراسری Portmaster را پیکربندی کنید.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "شروع گشت",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "دریافت کمک",
      "content": "گزارش اشکال بدهید، با پشتیبانی تماس بگیرید یا مستندات کامل Portmaster را ببینید.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "باز کردن صفحه",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "نسخه و ابزارها",
      "content": "نسخهٔ Portmaster را ببینید و از کنش‌ها و ابزارهای ویژه استفاده کنید.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "توقف موقت و ادامه",
      "content": "حفاظت و پایش شبکهٔ Portmaster را موقتاً غیرفعال کنید.\n\nانتخاب کنید که فقط SPN متوقف شود یا همهٔ حفاظت کاملاً غیرفعال گردد.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "خاموش کردن و راه‌اندازی دوباره",
      "content": "Portmaster را خاموش یا دوباره راه‌اندازی کنید.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "حالت رابط کاربری",
      "content": "مقدار تنظیمات و اطلاعات نمایش‌داده‌شده را سریع تغییر دهید.\n\nتنظیمات پنهان همچنان اعمال می‌شوند. پس از بستن رابط کاربری، حالت به پیش‌فرض برمی‌گردد.\n",
      "buttons": [
        {
          "name": "تغییر حالت پیش‌فرض رابط کاربری",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "وضعیت Portmaster",
      "content": "این سپر وضعیت کنونی Portmaster را نشان می‌دهد:\n\n- 🟢 همه‌چیز خوب است\n- 🟡 مشکلی هست، لطفاً بررسی کنید\n- 🔴 وضعیت خطرناک، فوراً واکنش دهید\n\nاین کد رنگی به شکل بخشی از نماد در سینی سیستم هم نمایش داده می‌شود.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "ارزیابی شبکه",
      "content": "حریم خصوصی‌تان را حتی هنگام اتصال به شبکه‌های تازه در کنترل داشته باشید.\n\nدر Portmaster تنظیماتی را پیکربندی می‌کنید که در یک محیط فعال باشند و در محیط دیگر نه؛ مثلاً اجازه دادن به اتصال‌های حساس در خانه ولی نه در کتابخانهٔ عمومی.\n\nتنها کاری که باید بکنید این است که هر بار به شبکهٔ دیگری وصل می‌شوید، ارزیابی شبکه را تغییر دهید.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "ارزیابی شبکه: قابل اعتماد",
      "content": "به امن بودن و حفاظت این شبکهٔ کنونی اطمینان دارید.\n\nنمونه‌ها:\n - شبکهٔ خانهٔ شما\n - شبکهٔ یک دوست قابل اعتماد\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "ارزیابی شبکه: نامطمئن",
      "content": "به شبکهٔ کنونی اطمینان ندارید و در این تردید هستید که امنیت و حریم خصوصی‌تان را حفظ کند.\n\nنمونه‌ها:\n - WiFi عمومی یک کافه، کتابخانه، قطار، هتل و...\n - شبکهٔ خویشاوندی که آشنایی چندانی با فناوری ندارد\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "ارزیابی شبکه: خطر",
      "content": "فکر می‌کنید شبکهٔ کنونی هک شده یا به شکلی خصمانه علیه شماست.\n\nنمونه‌ها:\n - چیز مشکوکی در شبکهٔ خانهٔ شما در جریان است\n\n<small>_توجه: در ارزیابی «خطر»، Portmaster به‌شدت محافظه‌کار می‌شود. این کار ممکن است کارکرد برنامه‌ها را مختل کند یا آن‌ها را بی‌استفاده سازد._</small>\n"
    },
    "broadcast-info": {
      "title": "اعلان‌های سراسری",
      "content": "اعلان‌های سراسری پیام‌های عمومی‌ای هستند که Portmaster هنگام بررسی به‌روزرسانی دانلود می‌کند.\n\nسپس Portmaster به‌صورت محلی تصمیم می‌گیرد کدام پیام‌ها نمایش داده شوند.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "بیشتر بدانید"
    },
    "dashboardIntro": {
      "title": "داشبورد",
      "content": "داشبورد نخستین نمای کلی از قابلیت‌های فعال Portmaster و اتفاقات دستگاه شما را در اختیارتان می‌گذارد.\n\nمگر آنکه خلافش ذکر شده باشد، همهٔ نمودارها و آمار نمایش‌داده‌شده بر پایهٔ چیزی است که Portmaster در ۱۰ دقیقهٔ گذشته دیده است و هر ۱۰ ثانیه تازه می‌شود.\n"
    },
    "networkMonitor": {
      "title": "فعالیت شبکه",
      "content": "همهٔ اتفاقات دستگاهتان را زیر نظر بگیرید.\n\nهمهٔ اتصال‌های شبکهٔ همهٔ برنامه‌ها و فرایندهایی را که در ۱۰ دقیقهٔ گذشته فعال بوده‌اند ببینید. برای بررسی بیشتر روی هر برنامه یا فرایند کلیک کنید.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "فعالیت شبکه",
      "content": "اتصال‌ها را همان‌طور که رخ می‌دهند پایش کنید. برای دیدن جزئیات و انجام اقدام روی هر اتصال کلیک کنید.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>خلاصهٔ وضعیت</b>\n<br /><br />\nاتصال‌های گروه‌بندی‌شده نواری رنگی دارند که شمار کل اتصال‌ها،\nو نیز درصد میان اتصال‌های مجاز (سبز) و اتصال‌های مسدود یا ناموفق (خاکستری) را نشان می‌دهد.\n<br /><br />\nهر اتصال جداگانه سه وضعیت دارد:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>مجاز</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>مسدود</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>ناموفق</b> <br />\n\nاگر دایره پر باشد، تنظیمات _کنونی_ شما اتصال را مجاز یا مسدود کرده است.<br />\nاگر دایره خالی باشد، تنظیمات _پیشین_ اتصال را مجاز یا مسدود کرده است.\nممکن است تنظیمات کنونی شما تصمیم دیگری بگیرد.\n"
    },
    "globalSettings": {
      "title": "تنظیمات سراسری",
      "content": "در اینجا می‌توانید ترجیحات سطح سیستم را تنظیم کنید و قواعد پیش‌فرض همهٔ برنامه‌ها و اتصال‌هایتان را پیکربندی کنید.\n\nساختن یک مجموعه‌قواعد سراسری سخت‌گیرانه‌تر و سپس ایجاد استثناها در تنظیمات برنامه‌ها که بر پیش‌فرض سراسری اولویت دارند، آسان است.\n"
    },
    "appsTitle": {
      "title": "نمای کلی برنامه‌ها",
      "content": "همهٔ برنامه‌ها یا فرایندهایی که Portmaster آن‌ها را فعال در شبکه دیده است اینجا فهرست می‌شوند و می‌توان پیکربندی‌شان کرد.\n\nبرنامه‌ها دسته‌بندی می‌شوند و هر کدام فقط یک بار ظاهر می‌شوند:\n\n- **فعال:** برنامه‌هایی که هم‌اکنون فعال‌اند و در پایشگر شبکه دیده می‌شوند\n- **اخیراً استفاده‌شده:** برنامه‌هایی که در هفتهٔ گذشته زمانی فعال بوده‌اند\n- **اخیراً ویرایش‌شده:** برنامه‌هایی که تنظیماتشان در هفتهٔ گذشته ویرایش شده است\n- **سایر:** همهٔ برنامه‌های دیگر\n"
    },
    "appSettings": {
      "title": "تنظیمات برنامه",
      "content": "در اینجا می‌توانید تنظیمات مخصوص یک برنامه را پیکربندی کنید که بر تنظیمات سراسری اولویت دارد.\n\nساختن یک مجموعه‌قواعد سراسری سخت‌گیرانه‌تر و سپس ایجاد استثناها در تنظیمات برنامه‌ها که بر پیش‌فرض سراسری اولویت دارند، آسان است.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "حالت نمایش",
      "content": "سریع تغییر دهید که کدام تنظیمات نمایش داده شوند:\n\n**نمایش فعال:**<br>\nفقط تنظیمات مخصوص برنامه را نشان بده که بر پیش‌فرض سراسری اولویت دارند.\n\n**نمایش همه:**<br>\nهمهٔ تنظیمات را نشان بده. تنظیمات مخصوص برنامه که بر پیش‌فرض سراسری اولویت دارند، برجسته می‌شوند.\n"
    },
    "appSettings-QuickSettings": {
      "title": "تغییر سریع مهم‌ترین تنظیمات",
      "content": "__مسدود کردن اتصال‌ها__\n\nکنش پیش‌فرض را برای زمانی تعیین کنید که هیچ تنظیم دیگری اتصال خروجی را مجاز یا مسدود نمی‌کند.\n\nاگر تنظیمات دیگری ممکن است این را نقض کنند، نقطه‌ای زرد کنار کلید شما را از استثناهای احتمالی آگاه می‌کند.\n\n__SPN__\n\nSPN را برای این برنامه سریع فعال یا غیرفعال کنید.\n\nاگر تنظیمات دیگری ممکن است این را نقض کنند، نقطه‌ای زرد کنار کلید شما را از استثناهای احتمالی آگاه می‌کند.\n\n__نگه داشتن تاریخچه__\n\nاتصال‌ها را در یک پایگاه داده (روی دیسک) ذخیره کنید تا بعداً بتوانید آن‌ها را ببینید و جست‌وجو کنید.\n\nاعمال تغییرات بر همهٔ اتصال‌ها ممکن است چند دقیقه طول بکشد.\n"
    },
    "support-page-related-issues": {
      "title": "جست‌وجوی محلی مشکلات",
      "content": "جست‌وجو در مشکلات عمومی فقط به‌صورت محلی انجام می‌شود، پس تا خودتان تصمیم نگیرید هیچ داده‌ای از دستگاهتان خارج نمی‌شود.\n\nمشکلات عمومی GitHub از طریق سامانهٔ پشتیبانی ما دانلود می‌شوند تا از تماس مستقیم با GitHub پیشگیری شود.\n"
    },
    "spn": {
      "title": "شبکهٔ حریم خصوصی Safing",
      "content": "شبکهٔ حریم خصوصی Safing (SPN) یک افزونه برای Portmaster است که هویت شما\nو ترافیک اینترنتیتان را از چشم‌های کنجکاو حفظ می‌کند. این شبکه اتصال‌های شما را روی چندین سرور پخش می‌کند\nو به شما امکان می‌دهد همزمان از مکان‌های بسیاری به اینترنت دسترسی داشته باشید\nتا ردپایتان را به‌طور مؤثر پنهان کنید.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "بیشتر بدانید"
    },
    "process-tags": {
      "title": "برچسب‌های فرایند",
      "content": "برچسب‌ها فرادادهٔ ویژهٔ فرایندها را نگه می‌دارند و Portmaster آن‌ها را گردآوری می‌کند. می‌توانید از این برچسب‌ها در اثرانگشت‌ها استفاده کنید تا تطبیق فرایندها بهتر انجام شود؛ کاری که در غیر این صورت بسیار دشوارتر یا ناممکن است."
    }
  },
  "fr": {
    "myKey": {
      "title": "Exemple de suggestion",
      "content": "Ceci est le contenu au format Markdown.\n\nVoici une fonctionnalité toute nouvelle et vraiment géniale que vous allez adorer !\nElle prend même en charge des fonctionnalités Markdown comme :\n- les listes ordonnées\n- avec plusieurs éléments\n\nEt les emojis :rocket:\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Montrez-moi !",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Bonjour !",
      "content": "Merci d'avoir installé Portmaster.\n"
    },
    "intro": {
      "title": "Suggestions Portmaster",
      "content": "Ouvrez les suggestions pour découvrir comment fonctionne Portmaster.\n\nDes suggestions comme celle-ci se trouvent partout dans Portmaster. Certaines vous permettent de parcourir un élément ou une fonctionnalité, comme ceci :\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Bouclier d'état et tableau de bord",
      "content": "Le bouclier vous donne un aperçu du statut de Portmaster. S'il prend une autre couleur que le vert, consultez la notification qui vous explique ce qui se passe.\n\n__Cliquez sur le bouclier pour ouvrir le tableau de bord.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Moniteur réseau",
      "content": "Surveillez et analysez tout ce qui se passe sur votre appareil.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Faire la visite guidée",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Paramètres par application",
      "content": "Configurez des paramètres par application qui remplacent les valeurs globales par défaut.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Faire la visite guidée",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "Carte du SPN",
      "content": "Consultez la carte du SPN et voyez comment vos connexions sont acheminées.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Paramètres globaux",
      "content": "Configurez les paramètres globaux de Portmaster.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Faire la visite guidée",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Obtenir de l'aide",
      "content": "Signalez un bug, contactez le support ou consultez la documentation détaillée de Portmaster.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Ouvrir la page",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Version et outils",
      "content": "Consultez la version de Portmaster et utilisez des actions et des outils spéciaux.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Mettre en pause et reprendre",
      "content": "Désactivez temporairement la protection et la surveillance du réseau de Portmaster.\n\nChoisissez de mettre en pause uniquement le SPN ou de désactiver complètement toute la protection.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Arrêter et redémarrer",
      "content": "Arrêtez ou redémarrez Portmaster.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Mode de l'interface",
      "content": "Modifiez rapidement la quantité de paramètres et d'informations affichés.\n\nLes paramètres masqués restent actifs. Après la fermeture de l'interface, le mode par défaut est rétabli.\n",
      "buttons": [
        {
          "name": "Changer le mode d'interface par défaut",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "État de Portmaster",
      "content": "Ce bouclier vous montre l'état actuel de Portmaster :\n\n- 🟢 tout va bien\n- 🟡 quelque chose ne va pas, veuillez enquêter\n- 🔴 situation dangereuse, réagissez immédiatement\n\nCe code couleur est également affiché dans l'icône de la zone de notification.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Évaluation du réseau",
      "content": "Gardez la maîtrise de votre vie privée même lorsque vous vous connectez à de nouveaux réseaux.\n\nDans Portmaster, vous définissez des paramètres actifs dans un environnement mais pas dans un autre, par exemple autoriser les connexions sensibles chez vous mais pas à la bibliothèque municipale.\n\nIl vous suffit de modifier l'évaluation du réseau chaque fois que vous vous connectez à un autre réseau.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Évaluation du réseau : de confiance",
      "content": "Vous considérez que le réseau actuel est sûr et qu'il vous protège.\n\nExemples :\n - votre réseau domestique\n - le réseau d'un ami de confiance\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Évaluation du réseau : non fiable",
      "content": "Vous ne faites pas confiance au réseau actuel et doutez qu'il préserve votre sécurité et votre vie privée.\n\nExemples :\n - le Wi-Fi public d'un café, d'une bibliothèque, d'un train, d'un hôtel…\n - le réseau d'un proche peu à l'aise avec l'informatique\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Évaluation du réseau : danger",
      "content": "Vous pensez que le réseau actuel est piraté ou autrement hostile à votre égard.\n\nExemples :\n - quelque chose de suspect se passe sur votre réseau domestique\n\n<small>_Remarque : avec l'évaluation « danger », Portmaster devient très protecteur. Cela peut perturber le fonctionnement des applications, voire les rendre inutilisables._</small>\n"
    },
    "broadcast-info": {
      "title": "Notifications de diffusion",
      "content": "Les notifications de diffusion sont des messages publics téléchargés par Portmaster lors de la recherche de mises à jour.\n\nPortmaster décide ensuite localement quels messages doivent être affichés.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "En savoir plus"
    },
    "dashboardIntro": {
      "title": "Tableau de bord",
      "content": "Le tableau de bord vous donne un premier aperçu des fonctionnalités actives de Portmaster et de ce qui se passe sur votre appareil.\n\nSauf indication contraire, tous les graphiques et statistiques affichés reposent sur les 10 dernières minutes et sont rafraîchis toutes les 10 secondes.\n"
    },
    "networkMonitor": {
      "title": "Activité réseau",
      "content": "Surveillez tout ce qui se passe sur votre appareil.\n\nConsultez toutes les connexions réseau des applications et des processus actifs au cours des 10 dernières minutes. Cliquez sur une application ou un processus pour en savoir plus.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Activité réseau",
      "content": "Suivez les connexions en temps réel. Cliquez sur une connexion pour afficher les détails et agir.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Résumé de l'état</b>\n<br /><br />\nLes connexions groupées comportent une barre colorée indiquant le nombre total de connexions,\nainsi que le pourcentage entre les connexions autorisées (en vert) et bloquées ou en échec (en gris).\n<br /><br />\nUne connexion individuelle a trois états :<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Autorisée</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Bloquée</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>En échec</b> <br />\n\nSi le cercle est plein, vos paramètres _actuels_ ont autorisé ou bloqué la connexion.<br />\nSi le cercle est vide, des paramètres _précédents_ ont autorisé ou bloqué la connexion.\nVos paramètres actuels pourraient décider autrement.\n"
    },
    "globalSettings": {
      "title": "Paramètres globaux",
      "content": "Vous pouvez ici définir des préférences à l'échelle du système et configurer des règles par défaut pour toutes vos applications et connexions.\n\nIl est facile de créer un ensemble de règles global plus strict, puis de créer des exceptions dans les paramètres des applications qui remplacent la valeur globale par défaut.\n"
    },
    "appsTitle": {
      "title": "Vue d'ensemble des applications",
      "content": "Toutes les applications ou processus que Portmaster a vus actifs sur le réseau sont listés ici et peuvent être configurés.\n\nLes applications sont classées par catégorie et n'apparaissent qu'une seule fois :\n\n- **Actives :** applications actuellement actives et visibles dans le moniteur réseau\n- **Récemment utilisées :** applications actives à un moment donné au cours de la semaine dernière\n- **Récemment modifiées :** applications dont les paramètres ont été modifiés au cours de la semaine dernière\n- **Autres :** toutes les autres applications\n"
    },
    "appSettings": {
      "title": "Paramètres de l'application",
      "content": "Vous pouvez ici configurer des paramètres propres à l'application qui remplacent les paramètres globaux.\n\nIl est facile de créer un ensemble de règles global plus strict, puis de créer des exceptions dans les paramètres de l'application qui remplacent la valeur globale par défaut.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Mode d'affichage",
      "content": "Modifiez rapidement les paramètres affichés :\n\n**Afficher les actifs :**<br>\nN'afficher que les paramètres propres à l'application qui remplacent la valeur globale par défaut.\n\n**Tout afficher :**<br>\nAfficher tous les paramètres. Les paramètres propres à l'application qui remplacent la valeur globale par défaut sont mis en évidence.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Modifier rapidement les paramètres les plus importants",
      "content": "__Bloquer les connexions__\n\nDéfinissez l'action par défaut lorsqu'aucun autre paramètre n'autorise ou ne bloque une connexion sortante.\n\nLorsque d'autres paramètres pourraient la remplacer, un point jaune à côté de l'interrupteur vous signale d'éventuelles exceptions.\n\n__SPN__\n\nActivez ou désactivez rapidement le SPN pour cette application.\n\nLorsque d'autres paramètres pourraient la remplacer, un point jaune à côté de l'interrupteur vous signale d'éventuelles exceptions.\n\n__Conserver l'historique__\n\nEnregistrez les connexions dans une base de données (sur le disque) pour les consulter et les rechercher plus tard.\n\nLes modifications peuvent prendre quelques minutes avant de s'appliquer à toutes les connexions.\n"
    },
    "support-page-related-issues": {
      "title": "Recherche locale de problèmes",
      "content": "Les problèmes publics sont uniquement recherchés localement, de sorte qu'aucune donnée ne quitte votre appareil tant que vous ne le décidez pas.\n\nLes problèmes publics GitHub sont téléchargés via notre système de support afin d'éviter toute exposition à GitHub.\n"
    },
    "spn": {
      "title": "Safing Privacy Network",
      "content": "Le Safing Privacy Network (SPN) est un module complémentaire de Portmaster qui protège votre identité\net votre trafic Internet des regards indiscrets. Il répartit vos connexions sur plusieurs serveurs,\nce qui vous permet d'accéder à Internet depuis de nombreux endroits à la fois afin de masquer\nefficacement vos traces.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "En savoir plus"
    },
    "process-tags": {
      "title": "Étiquettes de processus",
      "content": "Les étiquettes contiennent des métadonnées spéciales des processus et sont collectées par Portmaster. Vous pouvez utiliser ces étiquettes dans les empreintes pour mieux identifier les processus, ce qui serait sinon bien plus difficile, voire impossible à faire correctement."
    }
  },
  "hi": {
    "myKey": {
      "title": "टिपअप उदाहरण",
      "content": "यह Markdown में स्वरूपित सामग्री है।\n\nयह एक बेहद शानदार नई सुविधा है जो आपको ज़रूर पसंद आएगी!\nयह Markdown की ये सुविधाएँ भी सँभालता है, जैसे:\n- क्रमबद्ध सूचियाँ\n- कई आइटम वाली\n\nऔर :rocket: इमोजी\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "दिखाइए!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "नमस्ते!",
      "content": "Portmaster इंस्टॉल करने के लिए धन्यवाद।\n"
    },
    "intro": {
      "title": "Portmaster टिप्स",
      "content": "Portmaster कैसे काम करता है, यह जानने के लिए टिप्स खोलें।\n\nइस जैसी टिप्स Portmaster में हर जगह मिलेंगी। कुछ टिप्स के साथ आप किसी एलिमेंट या सुविधा की जानकारी घूम-घूम कर ले सकते हैं, जैसे यहाँ:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "स्टेटस शील्ड और डैशबोर्ड",
      "content": "शील्ड आपको Portmaster की स्थिति का ऊपरी-स्तरीय अवलोकन देती है। अगर यह हरे के अलावा किसी और रंग में बदल जाए, तो ऐसी सूचना देखें जो बताती है कि क्या हो रहा है।\n\n__डैशबोर्ड खोलने के लिए शील्ड पर क्लिक करें।__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "नेटवर्क मॉनिटर",
      "content": "अपने डिवाइस पर हो रही हर गतिविधि पर नज़र रखें और उसकी जाँच करें।\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "टूर शुरू करें",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "प्रति-ऐप सेटिंग्स",
      "content": "प्रति-ऐप सेटिंग्स कॉन्फ़िगर करें, जो वैश्विक डिफ़ॉल्ट को ओवरराइड करती हैं।\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "टूर शुरू करें",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "SPN मैप",
      "content": "SPN मैप देखें और जानें कि आपके कनेक्शन किस रास्ते से जाते हैं।\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "वैश्विक सेटिंग्स",
      "content": "Portmaster की वैश्विक सेटिंग्स कॉन्फ़िगर करें।\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "टूर शुरू करें",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "सहायता पाएँ",
      "content": "बग की रिपोर्ट करें, सहायता टीम से संपर्क करें या Portmaster के विस्तृत दस्तावेज़ देखें।\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "पेज खोलें",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "संस्करण और टूल्स",
      "content": "Portmaster का संस्करण देखें और विशेष क्रियाओं व टूल्स का उपयोग करें।\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "रोकें और फिर शुरू करें",
      "content": "Portmaster की सुरक्षा और नेटवर्क मॉनिटरिंग अस्थायी रूप से बंद करें।\n\nआप चुन सकते हैं कि केवल SPN रोकना है या पूरी सुरक्षा पूरी तरह बंद करनी है।\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "शटडाउन और रीस्टार्ट",
      "content": "Portmaster को शटडाउन या रीस्टार्ट करें।\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "UI मोड",
      "content": "दिखाई देने वाली सेटिंग्स और जानकारी की मात्रा तुरंत बदलें।\n\nछिपी हुई सेटिंग्स तब भी लागू रहती हैं। उपयोगकर्ता इंटरफ़ेस बंद करने के बाद यह डिफ़ॉल्ट पर लौट आता है।\n",
      "buttons": [
        {
          "name": "डिफ़ॉल्ट UI मोड बदलें",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Portmaster की स्थिति",
      "content": "यह शील्ड आपको Portmaster की मौजूदा स्थिति दिखाती है:\n\n- 🟢 सब कुछ ठीक है\n- 🟡 कुछ गड़बड़ है, कृपया जाँच करें\n- 🔴 खतरनाक स्थिति, तुरंत कार्रवाई करें\n\nयह रंग-संकेत सिस्टम ट्रे में आइकन के हिस्से के रूप में भी दिखता है।\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "नेटवर्क रेटिंग",
      "content": "नए नेटवर्क से जुड़ते समय भी अपनी निजता पर नियंत्रण रखें।\n\nPortmaster में आप ऐसी सेटिंग्स कॉन्फ़िगर कर सकते हैं जो एक माहौल में लागू हों और दूसरे में नहीं, जैसे घर पर संवेदनशील कनेक्शनों की अनुमति देना, लेकिन सार्वजनिक पुस्तकालय में नहीं।\n\nआपको बस हर बार दूसरे नेटवर्क से जुड़ने पर नेटवर्क रेटिंग बदलनी होती है।\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "नेटवर्क रेटिंग: विश्वसनीय",
      "content": "आपको भरोसा है कि मौजूदा नेटवर्क सुरक्षित है और आपकी रक्षा करता है।\n\nउदाहरण:\n - आपका होम नेटवर्क\n - किसी भरोसेमंद मित्र का नेटवर्क\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "नेटवर्क रेटिंग: अविश्वसनीय",
      "content": "आप मौजूदा नेटवर्क पर भरोसा नहीं करते और संदेह है कि यह आपकी सुरक्षा और निजता बनाए रखेगा।\n\nउदाहरण:\n - किसी कॉफ़ी शॉप, पुस्तकालय, ट्रेन, होटल आदि का सार्वजनिक WiFi\n - किसी तकनीकी रूप से अनभिज्ञ रिश्तेदार का नेटवर्क\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "नेटवर्क रेटिंग: खतरा",
      "content": "आपको लगता है कि मौजूदा नेटवर्क हैक हो चुका है या किसी और तरह से आपके प्रति शत्रुतापूर्ण है।\n\nउदाहरण:\n - आपके होम नेटवर्क में कुछ संदिग्ध हो रहा है\n\n<small>_ध्यान दें: \"खतरा\" रेटिंग में Portmaster बहुत ज़्यादा सुरक्षात्मक हो जाता है। इससे ऐप्स के काम करने में बाधा आ सकती है या वे बेकार हो सकते हैं।_</small>\n"
    },
    "broadcast-info": {
      "title": "ब्रॉडकास्ट सूचनाएँ",
      "content": "ब्रॉडकास्ट सूचनाएँ सार्वजनिक संदेश होते हैं, जिन्हें Portmaster अपडेट की जाँच करते समय डाउनलोड करता है।\n\nइसके बाद Portmaster स्थानीय रूप से तय करता है कि कौन-से संदेश दिखाए जाएँ।\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "और जानें"
    },
    "dashboardIntro": {
      "title": "डैशबोर्ड",
      "content": "डैशबोर्ड आपको Portmaster की सक्रिय सुविधाओं और आपके डिवाइस पर हो रही गतिविधि का पहला अवलोकन देता है।\n\nजब तक अलग से कुछ न कहा जाए, दिखाए गए सभी ग्राफ़ और आँकड़े पिछले 10 मिनट में Portmaster द्वारा देखी गई गतिविधि पर आधारित होते हैं और हर 10 सेकंड में रीफ़्रेश होते हैं।\n"
    },
    "networkMonitor": {
      "title": "नेटवर्क गतिविधि",
      "content": "अपने डिवाइस पर हो रही हर गतिविधि पर नज़र रखें।\n\nपिछले 10 मिनट में सक्रिय रहे सभी एप्लिकेशन और प्रोसेस के सभी नेटवर्क कनेक्शन देखें। आगे की जाँच के लिए किसी भी ऐप या प्रोसेस पर क्लिक करें।\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "नेटवर्क गतिविधि",
      "content": "कनेक्शन बनते समय उन पर नज़र रखें। विवरण देखने और कार्रवाई करने के लिए किसी भी कनेक्शन पर क्लिक करें।\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>स्थिति सारांश</b>\n<br /><br />\nसमूहित कनेक्शनों पर एक रंगीन पट्टी होती है, जो कुल कनेक्शनों की संख्या\nतथा अनुमत (हरे) और अवरुद्ध/विफल (ग्रे) कनेक्शनों के बीच का प्रतिशत दिखाती है।\n<br /><br />\nकिसी अलग कनेक्शन की तीन अवस्थाएँ होती हैं:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>अनुमत</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>अवरुद्ध</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>विफल</b> <br />\n\nअगर वृत्त भरा हुआ है, तो आपकी _मौजूदा_ सेटिंग्स ने कनेक्शन को अनुमति दी या अवरुद्ध किया।<br />\nअगर वृत्त खाली है, तो _पिछली_ सेटिंग्स ने कनेक्शन को अनुमति दी या अवरुद्ध किया।\nआपकी मौजूदा सेटिंग्स कुछ और तय कर सकती हैं।\n"
    },
    "globalSettings": {
      "title": "वैश्विक सेटिंग्स",
      "content": "यहाँ आप सिस्टम-व्यापी प्राथमिकताएँ सेट कर सकते हैं और अपने सभी ऐप्स व कनेक्शनों के लिए डिफ़ॉल्ट नियम कॉन्फ़िगर कर सकते हैं।\n\nसख़्त वैश्विक नियम-समूह बनाना और फिर ऐप सेटिंग्स में अपवाद बनाना आसान है, जो वैश्विक डिफ़ॉल्ट को ओवरराइड करते हैं।\n"
    },
    "appsTitle": {
      "title": "एप्लिकेशन अवलोकन",
      "content": "वे सभी एप्लिकेशन या प्रोसेस जिन्हें Portmaster ने नेटवर्क पर सक्रिय देखा, यहाँ सूचीबद्ध हैं और उन्हें कॉन्फ़िगर किया जा सकता है।\n\nऐप्स श्रेणियों में बँटे होते हैं और केवल एक बार दिखाई देते हैं:\n\n- **सक्रिय:** वे ऐप्स जो अभी सक्रिय हैं और नेटवर्क मॉनिटर में दिखाई देते हैं\n- **हाल ही में उपयोग किए गए:** वे ऐप्स जो पिछले सप्ताह के दौरान कभी सक्रिय थे\n- **हाल ही में संपादित:** वे ऐप्स जिनकी सेटिंग्स पिछले सप्ताह के दौरान संपादित की गईं\n- **अन्य:** बाकी सभी ऐप्स\n"
    },
    "appSettings": {
      "title": "ऐप सेटिंग्स",
      "content": "यहाँ आप ऐप-विशिष्ट सेटिंग्स कॉन्फ़िगर कर सकते हैं, जो वैश्विक सेटिंग्स को ओवरराइड करती हैं।\n\nसख़्त वैश्विक नियम-समूह बनाना और फिर ऐप सेटिंग्स में अपवाद बनाना आसान है, जो वैश्विक डिफ़ॉल्ट को ओवरराइड करते हैं।\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "प्रदर्शन मोड",
      "content": "कौन-सी सेटिंग्स दिखें, यह तुरंत बदलें:\n\n**सक्रिय देखें:**<br>\nकेवल वे ऐप-विशिष्ट सेटिंग्स दिखाएँ जो वैश्विक डिफ़ॉल्ट को ओवरराइड करती हैं।\n\n**सभी देखें:**<br>\nसभी सेटिंग्स दिखाएँ। जो ऐप-विशिष्ट सेटिंग्स वैश्विक डिफ़ॉल्ट को ओवरराइड करती हैं, वे हाइलाइट की जाती हैं।\n"
    },
    "appSettings-QuickSettings": {
      "title": "सबसे ज़रूरी सेटिंग्स तुरंत बदलें",
      "content": "__कनेक्शन अवरुद्ध करें__\n\nडिफ़ॉल्ट क्रिया सेट करें, जो तब लागू होती है जब कोई और सेटिंग किसी बाहर जाने वाले कनेक्शन को न अनुमति देती है न अवरुद्ध करती है।\n\nजब दूसरी सेटिंग्स इसे ओवरराइड कर सकती हों, तो टॉगल के बगल में एक पीला बिंदु संभावित अपवादों की जानकारी देता है।\n\n__SPN__\n\nइस ऐप के लिए SPN को तुरंत चालू या बंद करें।\n\nजब दूसरी सेटिंग्स इसे ओवरराइड कर सकती हों, तो टॉगल के बगल में एक पीला बिंदु संभावित अपवादों की जानकारी देता है।\n\n__इतिहास रखें__\n\nकनेक्शनों को डेटाबेस में (डिस्क पर) सहेजें, ताकि बाद में उन्हें देखा और खोजा जा सके।\n\nबदलावों को सभी कनेक्शनों पर लागू होने में कुछ मिनट लग सकते हैं।\n"
    },
    "support-page-related-issues": {
      "title": "स्थानीय समस्या खोज",
      "content": "सार्वजनिक इश्यू की खोज केवल स्थानीय रूप से होती है, इसलिए जब तक आप खुद तय न करें, कोई डेटा आपके डिवाइस से बाहर नहीं जाता।\n\nसार्वजनिक GitHub इश्यू हमारी सहायता प्रणाली के ज़रिए डाउनलोड किए जाते हैं, ताकि GitHub के सीधे संपर्क में आने से बचा जा सके।\n"
    },
    "spn": {
      "title": "Safing प्राइवेसी नेटवर्क",
      "content": "Safing प्राइवेसी नेटवर्क (SPN) एक Portmaster ऐड-ऑन है, जो आपकी पहचान\nऔर इंटरनेट ट्रैफ़िक को बाहरी नज़रों से बचाता है। यह आपके कनेक्शनों को कई सर्वरों पर फैला देता है,\nजिससे आप एक साथ कई जगहों से इंटरनेट का उपयोग कर पाते हैं,\nऔर आपके निशान असरदार ढंग से छिप जाते हैं।\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "और जानें"
    },
    "process-tags": {
      "title": "प्रोसेस टैग",
      "content": "टैग प्रोसेस का विशेष मेटाडेटा रखते हैं और इन्हें Portmaster इकट्ठा करता है। आप इन टैग का उपयोग फ़िंगरप्रिंट में कर सकते हैं, ताकि प्रोसेस का मिलान बेहतर हो सके, जो वरना सही ढंग से मिलाना कहीं ज़्यादा मुश्किल या नामुमकिन होता।"
    }
  },
  "id": {
    "myKey": {
      "title": "Contoh Tipup",
      "content": "Ini adalah konten yang diformat dengan Markdown.\n\nIni adalah fitur baru yang keren dan pasti Anda sukai!\nFitur ini bahkan mendukung kemampuan Markdown seperti:\n- daftar berurutan\n- dengan beberapa item\n\nDan emoji :rocket:\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Tunjukkan!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Halo!",
      "content": "Terima kasih telah memasang Portmaster.\n"
    },
    "intro": {
      "title": "Tips Portmaster",
      "content": "Buka tips untuk mempelajari cara kerja Portmaster.\n\nTips seperti ini bisa Anda temukan di seluruh Portmaster. Dengan sebagian tips Anda dapat mengikuti tur sebuah elemen atau fitur, seperti ini:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Perisai Status & Dasbor",
      "content": "Perisai memberi Anda gambaran umum tentang status Portmaster. Jika warnanya berubah menjadi selain hijau, carilah notifikasi yang menjelaskan apa yang sedang terjadi.\n\n__Klik perisai untuk membuka dasbor.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Pemantau Jaringan",
      "content": "Pantau dan selidiki semua yang terjadi di perangkat Anda.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Ikuti tur",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Pengaturan per Aplikasi",
      "content": "Atur pengaturan per aplikasi yang menimpa bawaan global.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Ikuti tur",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "Peta SPN",
      "content": "Lihat peta SPN dan ketahui bagaimana koneksi Anda dirutekan.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Pengaturan Global",
      "content": "Atur pengaturan global Portmaster.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Ikuti tur",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Dapatkan Bantuan",
      "content": "Laporkan bug, hubungi dukungan, atau baca dokumentasi Portmaster yang lengkap.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Buka Halaman",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Versi dan Alat",
      "content": "Lihat versi Portmaster dan gunakan tindakan serta alat khusus.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Jeda dan Lanjutkan",
      "content": "Nonaktifkan sementara perlindungan dan pemantauan jaringan Portmaster.\n\nPilih untuk menjeda SPN saja atau menonaktifkan seluruh perlindungan sepenuhnya.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Matikan dan Mulai Ulang",
      "content": "Matikan atau mulai ulang Portmaster.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Mode Antarmuka",
      "content": "Ubah dengan cepat banyaknya pengaturan dan informasi yang ditampilkan.\n\nPengaturan yang disembunyikan tetap berlaku. Setelah antarmuka pengguna ditutup, mode kembali ke bawaan.\n",
      "buttons": [
        {
          "name": "Ubah Mode Antarmuka Bawaan",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Status Portmaster",
      "content": "Perisai ini menunjukkan keadaan Portmaster saat ini:\n\n- 🟢 semuanya baik\n- 🟡 ada yang tidak beres, perlu perhatian\n- 🔴 kondisi berbahaya, segera bertindak\n\nKode warna ini juga ditampilkan sebagai bagian dari ikon di baki sistem.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Peringkat Jaringan",
      "content": "Kendalikan privasi Anda bahkan saat terhubung ke jaringan baru.\n\nDi Portmaster Anda mengatur agar suatu pengaturan aktif di satu lingkungan tetapi tidak di lingkungan lain, misalnya mengizinkan koneksi sensitif di rumah tetapi tidak di perpustakaan umum.\n\nAnda hanya perlu mengubah peringkat jaringan setiap kali terhubung ke jaringan yang berbeda.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Peringkat Jaringan: Tepercaya",
      "content": "Anda memercayai bahwa jaringan saat ini aman dan melindungi Anda.\n\nContoh:\n - jaringan rumah Anda\n - jaringan teman yang Anda percayai\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Peringkat Jaringan: Tidak Tepercaya",
      "content": "Anda tidak memercayai jaringan saat ini dan meragukan apakah jaringan itu akan menjaga keamanan serta privasi Anda.\n\nContoh:\n - WiFi publik di kedai kopi, perpustakaan, kereta, hotel, ...\n - jaringan kerabat yang kurang paham teknologi\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Peringkat Jaringan: Bahaya",
      "content": "Anda menganggap jaringan saat ini telah diretas atau bersikap bermusuhan terhadap Anda.\n\nContoh:\n - ada sesuatu yang mencurigakan di jaringan rumah Anda\n\n<small>_Catatan: Pada peringkat \"Bahaya\", Portmaster akan bersikap sangat protektif. Hal ini bisa merusak fungsionalitas aplikasi atau membuatnya tidak dapat digunakan._</small>\n"
    },
    "broadcast-info": {
      "title": "Notifikasi Siaran",
      "content": "Notifikasi Siaran adalah pesan publik yang diunduh Portmaster saat memeriksa pembaruan.\n\nPortmaster lalu memutuskan secara lokal pesan mana yang akan ditampilkan.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Pelajari Lebih Lanjut"
    },
    "dashboardIntro": {
      "title": "Dasbor",
      "content": "Dasbor memberi Anda gambaran awal tentang fitur aktif Portmaster dan apa yang terjadi di perangkat Anda.\n\nKecuali dinyatakan lain, semua grafik dan statistik yang ditampilkan didasarkan pada apa yang dilihat Portmaster dalam 10 menit terakhir dan diperbarui setiap 10 detik.\n"
    },
    "networkMonitor": {
      "title": "Aktivitas Jaringan",
      "content": "Pantau semua yang terjadi di perangkat Anda.\n\nLihat semua koneksi jaringan dari semua aplikasi dan proses yang aktif dalam 10 menit terakhir. Klik aplikasi atau proses mana pun untuk menyelidiki lebih lanjut.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Aktivitas Jaringan",
      "content": "Pantau koneksi saat koneksi itu terjadi. Klik koneksi mana pun untuk melihat detail dan mengambil tindakan.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Ringkasan Status</b>\n<br /><br />\nKoneksi yang dikelompokkan memiliki bilah berwarna yang menunjukkan jumlah total koneksi,\nserta persentase antara koneksi yang diizinkan (hijau) dan yang diblokir/gagal (abu-abu).\n<br /><br />\nSatu koneksi memiliki tiga keadaan:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Diizinkan</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Diblokir</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Gagal</b> <br />\n\nJika lingkarannya penuh, pengaturan Anda yang _saat ini_ mengizinkan atau memblokir koneksi tersebut.<br />\nJika lingkarannya kosong, pengaturan _sebelumnya_ yang mengizinkan atau memblokirnya.\nPengaturan Anda saat ini bisa saja memutuskan berbeda.\n"
    },
    "globalSettings": {
      "title": "Pengaturan Global",
      "content": "Di sini Anda dapat menetapkan preferensi seluruh sistem dan mengatur aturan bawaan untuk semua aplikasi serta koneksi Anda.\n\nMudah untuk membuat kumpulan aturan global yang lebih ketat, lalu membuat pengecualian di pengaturan aplikasi yang menimpa bawaan global.\n"
    },
    "appsTitle": {
      "title": "Ikhtisar Aplikasi",
      "content": "Semua aplikasi atau proses yang terlihat aktif di jaringan oleh Portmaster tercantum di sini dan dapat diatur.\n\nAplikasi dikategorikan dan hanya muncul sekali:\n\n- **Aktif:** aplikasi yang sedang aktif dan terlihat di Pemantau Jaringan\n- **Baru Digunakan:** aplikasi yang aktif dalam kurun waktu seminggu terakhir\n- **Baru Diedit:** aplikasi yang pengaturannya diedit dalam seminggu terakhir\n- **Lainnya:** semua aplikasi lain\n"
    },
    "appSettings": {
      "title": "Pengaturan Aplikasi",
      "content": "Di sini Anda dapat mengatur pengaturan khusus aplikasi yang menimpa pengaturan global.\n\nMudah untuk membuat kumpulan aturan global yang lebih ketat, lalu membuat pengecualian di pengaturan aplikasi yang menimpa bawaan global.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Mode Tampilan",
      "content": "Ubah dengan cepat pengaturan yang ditampilkan:\n\n**Tampilkan yang Aktif:**<br>\nHanya tampilkan pengaturan khusus aplikasi yang menimpa bawaan global.\n\n**Tampilkan Semua:**<br>\nTampilkan semua pengaturan. Pengaturan khusus aplikasi yang menimpa bawaan global akan disorot.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Ubah Pengaturan Terpenting dengan Cepat",
      "content": "__Blokir Koneksi__\n\nTetapkan tindakan bawaan untuk koneksi keluar yang tidak diizinkan atau diblokir oleh pengaturan lain.\n\nJika pengaturan lain dapat menimpanya, titik kuning di samping tuas akan memberi tahu Anda tentang kemungkinan pengecualian.\n\n__SPN__\n\nAktifkan atau nonaktifkan SPN untuk aplikasi ini dengan cepat.\n\nJika pengaturan lain dapat menimpanya, titik kuning di samping tuas akan memberi tahu Anda tentang kemungkinan pengecualian.\n\n__Simpan Riwayat__\n\nSimpan koneksi dalam basis data (di disk) agar nanti dapat dilihat dan ditelusuri.\n\nPerubahan mungkin butuh beberapa menit untuk berlaku pada semua koneksi.\n"
    },
    "support-page-related-issues": {
      "title": "Pencarian Masalah Lokal",
      "content": "Masalah publik hanya ditelusuri secara lokal, jadi tidak ada data yang keluar dari perangkat Anda sampai Anda memutuskan sebaliknya.\n\nMasalah publik di GitHub diunduh melalui sistem dukungan kami untuk mencegah paparan terhadap GitHub.\n"
    },
    "spn": {
      "title": "Jaringan Privasi Safing",
      "content": "Jaringan Privasi Safing (SPN) adalah pengaya Portmaster yang melindungi identitas\ndan lalu lintas Internet Anda dari mata yang mengintai. Jaringan ini menyebarkan koneksi Anda ke banyak server,\nsehingga Anda dapat mengakses Internet dari banyak tempat sekaligus untuk menyembunyikan\njejak Anda secara efektif.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Pelajari Lebih Lanjut"
    },
    "process-tags": {
      "title": "Tag Proses",
      "content": "Tag menyimpan metadata khusus proses dan dikumpulkan oleh Portmaster. Anda dapat memakai tag ini dalam sidik jari untuk mencocokkan proses dengan lebih baik, yang kalau tidak akan jauh lebih sulit atau bahkan mustahil dicocokkan dengan benar."
    }
  },
  "it": {
    "myKey": {
      "title": "Esempio di suggerimento",
      "content": "Questo è il contenuto formattato in Markdown.\n\nQuesta è una novità davvero fantastica che adorerai!\nSupporta anche funzionalità Markdown come:\n- elenchi ordinati\n- con più voci\n\nE emoji :rocket:\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Fammi vedere!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Ciao!",
      "content": "Grazie per aver installato Portmaster.\n"
    },
    "intro": {
      "title": "Suggerimenti di Portmaster",
      "content": "Apri i suggerimenti per scoprire come funziona Portmaster.\n\nSuggerimenti come questo si trovano in tutta l'applicazione. Con alcuni suggerimenti puoi esplorare un elemento o una funzionalità, così:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Scudo di stato e dashboard",
      "content": "Lo scudo offre una panoramica dello stato di Portmaster. Se assume un colore diverso dal verde, cerca una notifica che ti spieghi cosa sta succedendo.\n\n__Fai clic sullo scudo per aprire la dashboard.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Monitor di rete",
      "content": "Controlla e analizza tutto ciò che accade sul tuo dispositivo.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Fai il tour",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Impostazioni per app",
      "content": "Configura impostazioni per singola app che hanno la precedenza sui valori globali predefiniti.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Fai il tour",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "Mappa SPN",
      "content": "Visualizza la mappa SPN e scopri come vengono instradate le tue connessioni.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Impostazioni globali",
      "content": "Configura le impostazioni globali di Portmaster.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Fai il tour",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Ottieni assistenza",
      "content": "Segnala un bug, contatta l'assistenza o consulta la documentazione estesa di Portmaster.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Apri pagina",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Versione e strumenti",
      "content": "Visualizza la versione di Portmaster e usa azioni e strumenti speciali.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Metti in pausa e riprendi",
      "content": "Disattiva temporaneamente la protezione e il monitoraggio della rete di Portmaster.\n\nScegli se mettere in pausa solo la SPN o disattivare del tutto ogni protezione.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Arresta e riavvia",
      "content": "Arresta o riavvia Portmaster.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Modalità interfaccia",
      "content": "Cambia rapidamente la quantità di impostazioni e informazioni mostrate.\n\nLe impostazioni nascoste restano attive. Dopo aver chiuso l'interfaccia si torna alla modalità predefinita.\n",
      "buttons": [
        {
          "name": "Cambia modalità interfaccia predefinita",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Stato di Portmaster",
      "content": "Questo scudo mostra lo stato attuale di Portmaster:\n\n- 🟢 tutto bene\n- 🟡 qualcosa non va, indaga per favore\n- 🔴 situazione pericolosa, reagisci subito\n\nQuesto codice colore è mostrato anche nell'icona nella barra delle applicazioni.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Valutazione della rete",
      "content": "Proteggi la tua privacy anche quando ti connetti a nuove reti.\n\nIn Portmaster puoi impostare configurazioni attive in un ambiente ma non in un altro, ad esempio consentire connessioni sensibili a casa ma non alla biblioteca pubblica.\n\nDevi solo cambiare la valutazione della rete ogni volta che ti connetti a una rete diversa.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Valutazione della rete: affidabile",
      "content": "Ti fidi che la rete attuale sia sicura e ti protegga.\n\nEsempi:\n - la tua rete domestica\n - la rete di un amico fidato\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Valutazione della rete: non affidabile",
      "content": "Non ti fidi della rete attuale e dubiti che possa garantire sicurezza e privacy.\n\nEsempi:\n - il Wi-Fi pubblico di un bar, di una biblioteca, di un treno, di un hotel…\n - la rete di un parente poco esperto di tecnologia\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Valutazione della rete: pericolo",
      "content": "Ritieni che la rete attuale sia compromessa o comunque ostile nei tuoi confronti.\n\nEsempi:\n - nella tua rete domestica sta succedendo qualcosa di sospetto\n\n<small>_Nota: con la valutazione «pericolo» Portmaster diventa molto protettivo. Ciò può compromettere il funzionamento delle app o renderle inutilizzabili._</small>\n"
    },
    "broadcast-info": {
      "title": "Notifiche broadcast",
      "content": "Le notifiche broadcast sono messaggi pubblici scaricati da Portmaster durante il controllo degli aggiornamenti.\n\nPortmaster decide poi localmente quali messaggi mostrare.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Scopri di più"
    },
    "dashboardIntro": {
      "title": "Dashboard",
      "content": "La dashboard offre una prima panoramica delle funzionalità attive di Portmaster e di ciò che accade sul tuo dispositivo.\n\nSalvo diversa indicazione, tutti i grafici e le statistiche mostrati si basano sugli ultimi 10 minuti e vengono aggiornati ogni 10 secondi.\n"
    },
    "networkMonitor": {
      "title": "Attività di rete",
      "content": "Tieni sotto controllo tutto ciò che accade sul tuo dispositivo.\n\nEsamina tutte le connessioni di rete delle app e dei processi attivi negli ultimi 10 minuti. Fai clic su un'app o un processo per approfondire.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Attività di rete",
      "content": "Monitora le connessioni mentre avvengono. Fai clic su una connessione per vedere i dettagli e intervenire.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Riepilogo dello stato</b>\n<br /><br />\nLe connessioni raggruppate hanno una barra colorata che mostra il numero totale di connessioni,\noltre alla percentuale tra le connessioni consentite (verde) e quelle bloccate o non riuscite (grigio).\n<br /><br />\nUna singola connessione ha tre stati:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Consentita</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Bloccata</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Non riuscita</b> <br />\n\nSe il cerchio è pieno, le tue impostazioni _attuali_ hanno consentito o bloccato la connessione.<br />\nSe il cerchio è vuoto, impostazioni _precedenti_ hanno consentito o bloccato la connessione.\nLe tue impostazioni attuali potrebbero decidere diversamente.\n"
    },
    "globalSettings": {
      "title": "Impostazioni globali",
      "content": "Qui puoi impostare preferenze a livello di sistema e configurare regole predefinite per tutte le tue app e connessioni.\n\nÈ facile creare un insieme di regole globali più rigoroso e poi creare eccezioni nelle impostazioni delle app, che hanno la precedenza sul valore globale predefinito.\n"
    },
    "appsTitle": {
      "title": "Panoramica delle applicazioni",
      "content": "Qui sono elencate tutte le app o i processi che Portmaster ha visto attivi sulla rete, e puoi configurarli.\n\nLe app sono suddivise in categorie e compaiono una sola volta:\n\n- **Attive:** app attualmente attive e visibili nel monitor di rete\n- **Usate di recente:** app attive in qualche momento dell'ultima settimana\n- **Modificate di recente:** app le cui impostazioni sono state modificate nell'ultima settimana\n- **Altre:** tutte le altre app\n"
    },
    "appSettings": {
      "title": "Impostazioni dell'app",
      "content": "Qui puoi configurare impostazioni specifiche dell'app che hanno la precedenza su quelle globali.\n\nÈ facile creare un insieme di regole globali più rigoroso e poi creare eccezioni nelle impostazioni dell'app, che hanno la precedenza sul valore globale predefinito.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Modalità di visualizzazione",
      "content": "Cambia rapidamente quali impostazioni vengono mostrate:\n\n**Visualizza attive:**<br>\nMostra solo le impostazioni specifiche dell'app che hanno la precedenza sul valore globale predefinito.\n\n**Visualizza tutte:**<br>\nMostra tutte le impostazioni. Le impostazioni specifiche dell'app che hanno la precedenza sul valore globale predefinito sono evidenziate.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Modifica rapidamente le impostazioni più importanti",
      "content": "__Blocca connessioni__\n\nImposta l'azione predefinita per quando nient'altro consente o blocca una connessione in uscita.\n\nQuando altre impostazioni potrebbero sovrascriverla, un punto giallo accanto all'interruttore ti segnala possibili eccezioni.\n\n__SPN__\n\nAttiva o disattiva rapidamente la SPN per questa app.\n\nQuando altre impostazioni potrebbero sovrascriverla, un punto giallo accanto all'interruttore ti segnala possibili eccezioni.\n\n__Mantieni cronologia__\n\nSalva le connessioni in un database (su disco) per poterle visualizzare e cercare in seguito.\n\nLe modifiche possono richiedere un paio di minuti per essere applicate a tutte le connessioni.\n"
    },
    "support-page-related-issues": {
      "title": "Ricerca locale dei problemi",
      "content": "I problemi pubblici vengono cercati solo localmente, quindi nessun dato lascia il tuo dispositivo finché non decidi tu.\n\nI problemi pubblici di GitHub vengono scaricati tramite il nostro sistema di assistenza per evitare l'esposizione a GitHub.\n"
    },
    "spn": {
      "title": "Safing Privacy Network",
      "content": "Il Safing Privacy Network (SPN) è un componente aggiuntivo di Portmaster che protegge la tua identità\ne il tuo traffico Internet da sguardi indiscreti. Distribuisce le tue connessioni su più server,\nconsentendoti di accedere a Internet da molti luoghi contemporaneamente per nascondere\nefficacemente le tue tracce.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Scopri di più"
    },
    "process-tags": {
      "title": "Tag dei processi",
      "content": "I tag contengono metadati speciali dei processi e vengono raccolti da Portmaster. Puoi usare questi tag nelle impronte per identificare meglio i processi, cosa che altrimenti sarebbe molto più difficile o impossibile da fare correttamente."
    }
  },
  "ja": {
    "myKey": {
      "title": "ヒントアップの例",
      "content": "これは Markdown 形式のコンテンツです。\n\nこれは思わず気に入っていただける、まったく新しい機能です！\n次のような Markdown の機能にも対応しています。\n- 番号付きリスト\n- 複数の項目\n\nさらに :rocket: のような絵文字も使えます\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "見てみる",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "こんにちは！",
      "content": "Portmaster をインストールしていただきありがとうございます。\n"
    },
    "intro": {
      "title": "Portmaster のヒント",
      "content": "ヒントを開いて、Portmaster の仕組みを学びましょう。\n\nこのようなヒントは Portmaster のあちこちに用意されています。ヒントによっては、次のように要素や機能を順に案内してくれるものもあります。\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "ステータスシールドとダッシュボード",
      "content": "シールドは Portmaster の状態をひと目で把握できるようにします。緑以外の色に変わったら、何が起きているかを知らせる通知を確認してください。\n\n__シールドをクリックするとダッシュボードが開きます。__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "ネットワークモニター",
      "content": "デバイス上で起きているすべてのことを見渡して調べられます。\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "ツアーを開始",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "アプリごとの設定",
      "content": "全体の既定値より優先される、アプリごとの設定を行えます。\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "ツアーを開始",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "SPN マップ",
      "content": "SPN マップを表示して、接続がどのような経路を通るかを確認できます。\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "全体設定",
      "content": "Portmaster の全体設定を行えます。\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "ツアーを開始",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "ヘルプ",
      "content": "不具合の報告、サポートへの問い合わせ、Portmaster の詳しいドキュメントの閲覧ができます。\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "ページを開く",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "バージョンとツール",
      "content": "Portmaster のバージョンを確認し、特別な操作やツールを使えます。\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "一時停止と再開",
      "content": "Portmaster の保護とネットワーク監視を一時的に無効にします。\n\nSPN だけを一時停止するか、保護をすべて完全に無効にするかを選べます。\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "シャットダウンと再起動",
      "content": "Portmaster をシャットダウンまたは再起動します。\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "UI モード",
      "content": "表示される設定と情報の量をすばやく変更します。\n\n非表示の設定も有効なままです。ユーザーインターフェースを閉じると既定値に戻ります。\n",
      "buttons": [
        {
          "name": "既定の UI モードを変更",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Portmaster の状態",
      "content": "このシールドは Portmaster の現在の状態を示します。\n\n- 🟢 すべて正常\n- 🟡 何か問題があります。確認してください\n- 🔴 危険な状態です。すぐに対処してください\n\nこの色分けは、システムトレイのアイコンの一部としても表示されます。\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "ネットワーク評価",
      "content": "新しいネットワークに接続するときも、プライバシーを管理できます。\n\nPortmaster では、ある環境では有効で別の環境では無効になる設定を構成できます。たとえば、自宅では機密性の高い接続を許可し、公共の図書館では許可しない、といった使い方です。\n\n必要なのは、別のネットワークに接続するたびにネットワーク評価を変更することだけです。\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "ネットワーク評価: 信頼",
      "content": "現在のネットワークが安全で、あなたを守ってくれると信頼しています。\n\n例:\n - 自宅のネットワーク\n - 信頼できる友人のネットワーク\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "ネットワーク評価: 非信頼",
      "content": "現在のネットワークを信頼しておらず、安全性とプライバシーが保たれるか疑問に思っています。\n\n例:\n - 喫茶店、図書館、電車、ホテルなどの公衆 WiFi\n - IT に詳しくない親戚のネットワーク\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "ネットワーク評価: 危険",
      "content": "現在のネットワークが乗っ取られている、あるいは自分に対して敵対的だと考えています。\n\n例:\n - 自宅のネットワークで不審な動きがある\n\n<small>_注: 「危険」評価では、Portmaster は非常に強い保護動作になります。そのためアプリの機能が損なわれたり、使えなくなったりする可能性があります。_</small>\n"
    },
    "broadcast-info": {
      "title": "ブロードキャスト通知",
      "content": "ブロードキャスト通知は、Portmaster がアップデートを確認するときにダウンロードする公開メッセージです。\n\nどのメッセージを表示するかは、Portmaster がローカルで判断します。\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "詳しく見る"
    },
    "dashboardIntro": {
      "title": "ダッシュボード",
      "content": "ダッシュボードでは、Portmaster の有効な機能と、デバイスで起きていることの全体像をまず把握できます。\n\n特に断りのない限り、表示されるグラフや統計はすべて、Portmaster が過去 10 分間に観測した内容に基づいており、10 秒ごとに更新されます。\n"
    },
    "networkMonitor": {
      "title": "ネットワークアクティビティ",
      "content": "デバイス上で起きているすべてのことを見渡せます。\n\n過去 10 分間に動作していたすべてのアプリケーションとプロセスのネットワーク接続を確認できます。詳しく調べるには、アプリやプロセスをクリックしてください。\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "ネットワークアクティビティ",
      "content": "接続が行われるたびに監視できます。詳細の表示や対処を行うには、接続をクリックしてください。\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>状態の概要</b>\n<br /><br />\nグループ化された接続には、接続の総量と、\n許可された接続（緑）とブロックまたは失敗した接続（グレー）の割合を示す色付きのバーが表示されます。\n<br /><br />\n個々の接続には 3 つの状態があります:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>許可</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>ブロック</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>失敗</b> <br />\n\n円が塗りつぶされている場合、_現在の_ 設定がその接続を許可またはブロックしました。<br />\n円が空の場合、_以前の_ 設定がその接続を許可またはブロックしました。\n現在の設定では別の判断になる可能性があります。\n"
    },
    "globalSettings": {
      "title": "全体設定",
      "content": "ここではシステム全体の環境設定を行い、すべてのアプリと接続に適用される既定のルールを構成できます。\n\nより厳しい全体ルールセットを作り、アプリ設定で例外を作って全体の既定値を上書きする、という使い方が簡単にできます。\n"
    },
    "appsTitle": {
      "title": "アプリケーションの概要",
      "content": "Portmaster がネットワーク上で動作を確認したすべてのアプリケーションやプロセスがここに一覧表示され、設定できます。\n\nアプリは分類され、それぞれ 1 か所にだけ表示されます:\n\n- **アクティブ:** 現在動作中で、ネットワークモニターに表示されているアプリ\n- **最近使用:** 過去 1 週間のどこかで動作していたアプリ\n- **最近編集:** 過去 1 週間以内に設定が編集されたアプリ\n- **その他:** それ以外のすべてのアプリ\n"
    },
    "appSettings": {
      "title": "アプリ設定",
      "content": "ここでは全体設定より優先される、アプリ固有の設定を行えます。\n\nより厳しい全体ルールセットを作り、アプリ設定で例外を作って全体の既定値を上書きする、という使い方が簡単にできます。\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "表示モード",
      "content": "表示する設定をすばやく切り替えます:\n\n**アクティブを表示:**<br>\n全体の既定値を上書きするアプリ固有の設定だけを表示します。\n\n**すべてを表示:**<br>\nすべての設定を表示します。全体の既定値を上書きするアプリ固有の設定は強調表示されます。\n"
    },
    "appSettings-QuickSettings": {
      "title": "重要な設定をすばやく変更",
      "content": "__接続をブロック__\n\nほかに送信接続を許可もブロックもしない設定がないときの、既定の動作を設定します。\n\nほかの設定がこれを上書きする可能性がある場合、トグルの横に黄色い点が表示され、例外があるかもしれないことを知らせます。\n\n__SPN__\n\nこのアプリの SPN をすばやく有効または無効にします。\n\nほかの設定がこれを上書きする可能性がある場合、トグルの横に黄色い点が表示され、例外があるかもしれないことを知らせます。\n\n__履歴を保持__\n\n後から確認・検索できるよう、接続をデータベース（ディスク上）に保存します。\n\n変更がすべての接続に反映されるまで数分かかることがあります。\n"
    },
    "support-page-related-issues": {
      "title": "ローカルでの問題検索",
      "content": "公開されている問題はローカルでのみ検索されるため、あなたが決めるまでデータがデバイスの外に出ることはありません。\n\n公開されている GitHub の問題は、GitHub に直接アクセスしないよう、当社のサポートシステム経由でダウンロードされます。\n"
    },
    "spn": {
      "title": "Safing プライバシーネットワーク",
      "content": "Safing プライバシーネットワーク（SPN）は Portmaster のアドオンで、あなたの身元\nとインターネットトラフィックを覗き見から守ります。接続を複数のサーバーに分散させ、\n一度に多くの場所からインターネットへアクセスできるようにすることで、\n痕跡を効果的に隠します。\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "詳しく見る"
    },
    "process-tags": {
      "title": "プロセスタグ",
      "content": "タグはプロセスが持つ特別なメタデータで、Portmaster によって収集されます。このタグはフィンガープリントで利用でき、プロセスの照合をより正確に行えます。タグがなければ、正しく照合することははるかに難しく、あるいは不可能になります。"
    }
  },
  "ko": {
    "myKey": {
      "title": "팁업 예시",
      "content": "이것은 Markdown 형식의 콘텐츠입니다.\n\n이것은 꼭 마음에 드실 아주 멋진 새 기능입니다!\n심지어 다음과 같은 Markdown 기능도 지원합니다.\n- 번호가 있는 목록\n- 여러 항목이 있는 목록\n\n그리고 :rocket: 같은 이모지도 됩니다\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "보여 주세요!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "안녕하세요!",
      "content": "Portmaster를 설치해 주셔서 감사합니다.\n"
    },
    "intro": {
      "title": "Portmaster 팁",
      "content": "팁을 열어 Portmaster가 어떻게 작동하는지 알아보세요.\n\n이와 같은 팁은 Portmaster 곳곳에 있습니다. 일부 팁에서는 다음과 같이 요소나 기능을 차례로 둘러볼 수 있습니다.\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "상태 보호막과 대시보드",
      "content": "보호막은 Portmaster의 상태를 한눈에 보여 줍니다. 초록색이 아닌 다른 색으로 바뀌면 무슨 일이 벌어지는지 알려 주는 알림을 확인하세요.\n\n__보호막을 클릭하면 대시보드가 열립니다.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "네트워크 모니터",
      "content": "기기에서 일어나는 모든 일을 살펴보고 조사하세요.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "둘러보기 시작",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "앱별 설정",
      "content": "전역 기본값보다 우선하는 앱별 설정을 구성하세요.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "둘러보기 시작",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "SPN 지도",
      "content": "SPN 지도를 확인하고 연결이 어떤 경로로 흐르는지 살펴보세요.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "전역 설정",
      "content": "Portmaster의 전역 설정을 구성하세요.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "둘러보기 시작",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "도움말",
      "content": "버그를 신고하고, 지원팀에 문의하고, Portmaster의 상세 문서를 확인하세요.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "페이지 열기",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "버전 및 도구",
      "content": "Portmaster의 버전을 확인하고 특수 작업과 도구를 사용하세요.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "일시 중지 및 재개",
      "content": "Portmaster의 보호와 네트워크 모니터링을 일시적으로 끕니다.\n\nSPN만 일시 중지할지, 아니면 모든 보호를 완전히 끌지 선택하세요.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "종료 및 재시작",
      "content": "Portmaster를 종료하거나 다시 시작합니다.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "UI 모드",
      "content": "표시되는 설정과 정보의 양을 빠르게 변경합니다.\n\n숨긴 설정도 여전히 적용됩니다. 사용자 인터페이스를 닫으면 기본값으로 돌아갑니다.\n",
      "buttons": [
        {
          "name": "기본 UI 모드 변경",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Portmaster 상태",
      "content": "이 보호막은 Portmaster의 현재 상태를 보여 줍니다.\n\n- 🟢 모두 정상\n- 🟡 문제가 있습니다. 확인해 주세요\n- 🔴 위험한 상태입니다. 즉시 대응하세요\n\n이 색상 표시는 시스템 트레이 아이콘의 일부로도 나타납니다.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "네트워크 등급",
      "content": "새 네트워크에 연결할 때도 개인정보를 관리하세요.\n\nPortmaster에서는 한 환경에서는 활성이고 다른 환경에서는 비활성인 설정을 구성할 수 있습니다. 예를 들어 집에서는 민감한 연결을 허용하지만 공공 도서관에서는 허용하지 않는 식입니다.\n\n다른 네트워크에 연결할 때마다 네트워크 등급을 바꾸기만 하면 됩니다.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "네트워크 등급: 신뢰",
      "content": "현재 네트워크가 안전하고 나를 지켜 준다고 신뢰합니다.\n\n예:\n - 우리 집 네트워크\n - 신뢰하는 친구의 네트워크\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "네트워크 등급: 신뢰 안 함",
      "content": "현재 네트워크를 신뢰하지 않으며, 안전과 개인정보를 지켜 줄지 의문을 품고 있습니다.\n\n예:\n - 카페, 도서관, 기차, 호텔 등의 공용 WiFi\n - IT에 밝지 않은 친척의 네트워크\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "네트워크 등급: 위험",
      "content": "현재 네트워크가 해킹당했거나 나에게 적대적이라고 생각합니다.\n\n예:\n - 우리 집 네트워크에서 의심스러운 일이 벌어지고 있음\n\n<small>_참고: “위험” 등급에서는 Portmaster가 매우 강하게 보호합니다. 이 때문에 앱의 기능이 망가지거나 쓸모없어질 수 있습니다._</small>\n"
    },
    "broadcast-info": {
      "title": "브로드캐스트 알림",
      "content": "브로드캐스트 알림은 Portmaster가 업데이트를 확인할 때 내려받는 공개 메시지입니다.\n\n그다음 어떤 메시지를 표시할지는 Portmaster가 로컬에서 결정합니다.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "자세히 알아보기"
    },
    "dashboardIntro": {
      "title": "대시보드",
      "content": "대시보드는 Portmaster의 활성 기능과 기기에서 일어나는 일을 먼저 한눈에 보여 줍니다.\n\n별도로 언급하지 않는 한, 표시되는 모든 그래프와 통계는 Portmaster가 지난 10분 동안 관찰한 내용을 바탕으로 하며 10초마다 새로 고쳐집니다.\n"
    },
    "networkMonitor": {
      "title": "네트워크 활동",
      "content": "기기에서 일어나는 모든 일을 살펴보세요.\n\n지난 10분 동안 활성 상태였던 모든 애플리케이션과 프로세스의 네트워크 연결을 확인하세요. 자세히 조사하려면 앱이나 프로세스를 클릭하세요.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "네트워크 활동",
      "content": "연결이 일어나는 대로 지켜보세요. 세부 정보를 보고 조치하려면 연결을 클릭하세요.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>상태 요약</b>\n<br /><br />\n그룹으로 묶인 연결에는 전체 연결 수와\n허용된 연결(녹색)과 차단되거나 실패한 연결(회색) 사이의 비율을 보여 주는 색 막대가 있습니다.\n<br /><br />\n개별 연결에는 세 가지 상태가 있습니다:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>허용</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>차단</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>실패</b> <br />\n\n원이 채워져 있으면 _현재_ 설정이 그 연결을 허용하거나 차단한 것입니다.<br />\n원이 비어 있으면 _이전_ 설정이 그 연결을 허용하거나 차단한 것입니다.\n현재 설정에서는 다르게 판단할 수 있습니다.\n"
    },
    "globalSettings": {
      "title": "전역 설정",
      "content": "여기에서 시스템 전체 환경 설정을 지정하고, 모든 앱과 연결에 적용되는 기본 규칙을 구성할 수 있습니다.\n\n더 엄격한 전역 규칙 집합을 만들고, 앱 설정에서 예외를 만들어 전역 기본값을 덮어쓰는 방식이 간편합니다.\n"
    },
    "appsTitle": {
      "title": "애플리케이션 개요",
      "content": "Portmaster가 네트워크에서 활성 상태로 확인한 모든 애플리케이션과 프로세스가 여기에 표시되며 구성할 수 있습니다.\n\n앱은 분류되어 한 곳에만 나타납니다:\n\n- **활성:** 현재 활성 상태이며 네트워크 모니터에 표시되는 앱\n- **최근 사용:** 지난주 중 언제가 활성 상태였던 앱\n- **최근 편집:** 지난주 안에 설정이 편집된 앱\n- **기타:** 그 밖의 모든 앱\n"
    },
    "appSettings": {
      "title": "앱 설정",
      "content": "여기에서 전역 설정보다 우선하는 앱별 설정을 구성할 수 있습니다.\n\n더 엄격한 전역 규칙 집합을 만들고, 앱 설정에서 예외를 만들어 전역 기본값을 덮어쓰는 방식이 간편합니다.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "표시 모드",
      "content": "어떤 설정을 표시할지 빠르게 바꿉니다:\n\n**활성 보기:**<br>\n전역 기본값을 덮어쓰는 앱별 설정만 표시합니다.\n\n**전체 보기:**<br>\n모든 설정을 표시합니다. 전역 기본값을 덮어쓰는 앱별 설정은 강조 표시됩니다.\n"
    },
    "appSettings-QuickSettings": {
      "title": "가장 중요한 설정 빠르게 변경",
      "content": "__연결 차단__\n\n다른 어떤 설정도 나가는 연결을 허용하거나 차단하지 않을 때 적용할 기본 동작을 정합니다.\n\n다른 설정이 이를 덮어쓸 수 있으면 토글 옆의 노란 점이 가능한 예외를 알려 줍니다.\n\n__SPN__\n\n이 앱의 SPN을 빠르게 켜거나 끕니다.\n\n다른 설정이 이를 덮어쓸 수 있으면 토글 옆의 노란 점이 가능한 예외를 알려 줍니다.\n\n__기록 보관__\n\n나중에 확인하고 검색할 수 있도록 연결을 데이터베이스(디스크)에 저장합니다.\n\n변경 사항이 모든 연결에 적용되기까지 몇 분 걸릴 수 있습니다.\n"
    },
    "support-page-related-issues": {
      "title": "로컬 문제 검색",
      "content": "공개된 문제는 로컬에서만 검색되므로, 직접 결정하기 전까지 어떤 데이터도 기기 밖으로 나가지 않습니다.\n\n공개된 GitHub 문제는 GitHub에 직접 노출되지 않도록 자체 지원 시스템을 통해 내려받습니다.\n"
    },
    "spn": {
      "title": "Safing 프라이버시 네트워크",
      "content": "Safing 프라이버시 네트워크(SPN)는 Portmaster의 애드온으로, 여러분의 신원과\n인터넷 트래픽을 엿보는 시선으로부터 보호합니다. 연결을 여러 서버에 분산시켜\n한 번에 여러 위치에서 인터넷에 접속할 수 있게 함으로써\n흔적을 효과적으로 감춥니다.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "자세히 알아보기"
    },
    "process-tags": {
      "title": "프로세스 태그",
      "content": "태그는 프로세스의 특별한 메타데이터를 담고 있으며 Portmaster가 수집합니다. 이 태그를 지문에서 활용하면 프로세스를 더 정확하게 대조할 수 있습니다. 태그가 없다면 올바른 대조가 훨씬 어렵거나 불가능할 수 있습니다."
    }
  },
  "nl": {
    "myKey": {
      "title": "Tipvoorbeeld",
      "content": "Dit is de inhoud met Markdown-opmaak.\n\nDit is een supergave nieuwe functie waar je van gaat houden!\nHij ondersteunt zelfs markdown-functies zoals:\n- genummerde lijsten\n- met meerdere items\n\nEn :rocket: emoji's\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Laat me zien!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Hallo daar!",
      "content": "Bedankt voor het installeren van de Portmaster.\n"
    },
    "intro": {
      "title": "Portmaster-tips",
      "content": "Open tips om te leren hoe de Portmaster werkt.\n\nTips zoals deze vind je door de hele Portmaster. Bij sommige tips kun je een element of een functie verkennen, zoals deze:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Statusschild & dashboard",
      "content": "Het schild geeft je een overzicht op hoog niveau van de status van de Portmaster. Wordt het een andere kleur dan groen, zoek dan een melding die vertelt wat er aan de hand is.\n\n__Klik op het schild om het dashboard te openen.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Netwerkmonitor",
      "content": "Overzie en onderzoek alles wat op je apparaat gebeurt.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Take the tour",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Instellingen per app",
      "content": "Configureer instellingen per app die de globale standaard overschrijven.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Take the tour",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "SPN-kaart",
      "content": "Bekijk de SPN-kaart en zie hoe je verbindingen worden gerouteerd.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Globale instellingen",
      "content": "Configureer de globale Portmaster-instellingen.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Take the tour",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Hulp krijgen",
      "content": "Meld een bug, neem contact op met support of bekijk de uitgebreide Portmaster-documentatie.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Open Page",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Versie en hulpmiddelen",
      "content": "Bekijk de versie van de Portmaster en gebruik speciale acties en hulpmiddelen.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Pauzeren en hervatten",
      "content": "Schakel de bescherming en netwerkmonitoring van de Portmaster tijdelijk uit.\n\nKies ervoor om alleen SPN te pauzeren of alle bescherming volledig uit te schakelen.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Afsluiten en herstarten",
      "content": "Sluit de Portmaster af of start hem opnieuw.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "UI-modus",
      "content": "Wijzig snel de hoeveelheid getoonde instellingen en informatie.\n\nVerborgen instellingen blijven actief. Na het sluiten van de gebruikersinterface wordt het weer de standaard.\n",
      "buttons": [
        {
          "name": "Change Default UI Mode",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Portmaster-status",
      "content": "Dit schild toont de huidige status van de Portmaster:\n\n- 🟢 alles is in orde\n- 🟡 er is iets mis, onderzoek het alsjeblieft\n- 🔴 gevaarlijke situatie, reageer onmiddellijk\n\nDeze kleurcode wordt ook getoond als onderdeel van het pictogram in het systeemvak.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Netwerkbeoordeling",
      "content": "Beheer je privacy, ook wanneer je verbinding maakt met nieuwe netwerken.\n\nIn de Portmaster stel je instellingen in die in de ene omgeving actief zijn en in de andere niet, bijvoorbeeld gevoelige verbindingen thuis toestaan, maar niet in de openbare bibliotheek.\n\nHet enige wat je hoeft te doen is de netwerkbeoordeling wijzigen wanneer je verbinding maakt met een ander netwerk.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Netwerkbeoordeling: Vertrouwd",
      "content": "Je vertrouwt erop dat het huidige netwerk veilig is en je beschermt.\n\nVoorbeelden:\n - je thuisnetwerk\n - het netwerk van een vertrouwde vriend\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Netwerkbeoordeling: Onvertrouwd",
      "content": "Je vertrouwt het huidige netwerk niet en vraagt je af of het je veilig en privé houdt.\n\nVoorbeelden:\n - openbare wifi van een koffiebar, een bibliotheek, een trein, een hotel, ...\n - het netwerk van een niet-technische kennis\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Netwerkbeoordeling: Gevaar",
      "content": "Je denkt dat het huidige netwerk gehackt is of anderszins vijandig tegenover je staat.\n\nVoorbeelden:\n - er gebeurt iets verdachts in je thuisnetwerk\n\n<small>_Let op: bij de beoordeling \"Gevaar\" wordt de Portmaster erg beschermend. Dit kan de functionaliteit van apps breken of ze onbruikbaar maken._</small>\n"
    },
    "broadcast-info": {
      "title": "Uitzendmeldingen",
      "content": "Uitzendmeldingen zijn openbare berichten die de Portmaster downloadt bij het controleren op updates.\n\nDe Portmaster beslist vervolgens lokaal welke berichten worden getoond.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Meer informatie"
    },
    "dashboardIntro": {
      "title": "Dashboard",
      "content": "Het dashboard geeft je een eerste overzicht van de actieve functies van de Portmaster en van wat er op je apparaat gebeurt.\n\nTenzij anders vermeld zijn alle getoonde grafieken en statistieken gebaseerd op wat de Portmaster in de laatste 10 minuten heeft gezien en worden ze elke 10 seconden vernieuwd.\n"
    },
    "networkMonitor": {
      "title": "Netwerkactiviteit",
      "content": "Overzie alles wat op je apparaat gebeurt.\n\nBekijk alle netwerkverbindingen van alle applicaties en processen die in de laatste 10 minuten actief waren. Klik op een app of proces om verder te onderzoeken.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Netwerkactiviteit",
      "content": "Volg verbindingen terwijl ze gebeuren. Klik op een verbinding om details te bekijken en actie te ondernemen.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Statusoverzicht</b>\n<br /><br />\nGegroepeerde verbindingen hebben een gekleurde balk die het totale aantal verbindingen toont,\nevenals het percentage tussen toegestane (groen) en geblokkeerde/mislukte verbindingen (grijs).\n<br /><br />\nEen afzonderlijke verbinding heeft drie toestanden:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Toegestaan</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Geblokkeerd</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Mislukt</b> <br />\n\nAls de cirkel vol is, hebben je _huidige_ instellingen de verbinding toegestaan of geblokkeerd.<br />\nAls de cirkel leeg is, hebben _eerdere_ instellingen de verbinding toegestaan of geblokkeerd.\nJe huidige instellingen kunnen anders beslissen.\n"
    },
    "globalSettings": {
      "title": "Globale instellingen",
      "content": "Hier kun je systeembrede voorkeuren instellen en standaardregels configureren voor al je apps en verbindingen.\n\nHet is eenvoudig om een strengere globale regelset te maken en daarna uitzonderingen in de app-instellingen te maken, die de globale standaard overschrijven.\n"
    },
    "appsTitle": {
      "title": "Applicatieoverzicht",
      "content": "Alle applicaties of processen die de Portmaster actief op het netwerk heeft gezien, worden hier vermeld en kunnen hier worden geconfigureerd.\n\nApps zijn ingedeeld in categorieën en verschijnen slechts één keer:\n\n- **Actief:** apps die momenteel actief zijn en zichtbaar zijn in de netwerkmonitor\n- **Onlangs gebruikt:** apps die in de afgelopen week enige tijd actief waren\n- **Onlangs bewerkt:** apps waarvan de instellingen in de afgelopen week zijn bewerkt\n- **Overig:** alle andere apps\n"
    },
    "appSettings": {
      "title": "App-instellingen",
      "content": "Hier kun je app-specifieke instellingen configureren die de globale instellingen overschrijven.\n\nHet is eenvoudig om een strengere globale regelset te maken en daarna uitzonderingen in de app-instellingen te maken, die de globale standaard overschrijven.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Weergavemodus",
      "content": "Wijzig snel welke instellingen worden getoond:\n\n**Actief tonen:**<br>\nToon alleen app-specifieke instellingen die de globale standaard overschrijven.\n\n**Alles tonen:**<br>\nToon alle instellingen. App-specifieke instellingen die de globale standaard overschrijven, zijn gemarkeerd.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Wijzig snel de belangrijkste instellingen",
      "content": "__Verbindingen blokkeren__\n\nStel de standaardactie in voor wanneer niets anders een uitgaande verbinding toestaat of blokkeert.\n\nWanneer andere instellingen dit kunnen overschrijven, informeert een gele stip naast de schakelaar je over mogelijke uitzonderingen.\n\n__SPN__\n\nSchakel SPN voor deze app snel in of uit.\n\nWanneer andere instellingen dit kunnen overschrijven, informeert een gele stip naast de schakelaar je over mogelijke uitzonderingen.\n\n__Geschiedenis bewaren__\n\nBewaar verbindingen in een database (op schijf), zodat je ze later kunt bekijken en doorzoeken.\n\nHet kan een paar minuten duren voordat wijzigingen op alle verbindingen zijn toegepast.\n"
    },
    "support-page-related-issues": {
      "title": "Lokaal zoeken naar problemen",
      "content": "Openbare problemen worden alleen lokaal doorzocht, zodat er geen gegevens je apparaat verlaten totdat je daar zelf voor kiest.\n\nDe openbare GitHub-problemen worden via ons supportsysteem gedownload om blootstelling aan GitHub te voorkomen.\n"
    },
    "spn": {
      "title": "Safing Privacy Network",
      "content": "Het Safing Privacy Network (SPN) is een Portmaster-add-on die je identiteit\nen je internetverkeer beschermt tegen nieuwsgierige blikken. Het verdeelt je verbindingen over meerdere servers,\nwaardoor je vanaf veel plaatsen tegelijk toegang hebt tot het internet om je sporen\neffectief te verbergen.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Meer informatie"
    },
    "process-tags": {
      "title": "Procestags",
      "content": "Tags bevatten speciale metadata van processen en worden door de Portmaster verzameld. Je kunt deze tags in fingerprints gebruiken om processen beter te matchen, wat anders veel moeilijker of zelfs onmogelijk correct te matchen zou zijn."
    }
  },
  "pl": {
    "myKey": {
      "title": "Przykład podpowiedzi",
      "content": "To jest treść sformatowana w Markdown.\n\nTo superfajna, nowa funkcja, którą pokochasz!\nObsługuje nawet funkcje markdownu, takie jak:\n- listy uporządkowane\n- z wieloma elementami\n\nOraz emoji :rocket:\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Pokaż mi!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Cześć!",
      "content": "Dziękujemy za zainstalowanie Portmastera.\n"
    },
    "intro": {
      "title": "Wskazówki Portmastera",
      "content": "Otwórz podpowiedzi, aby dowiedzieć się, jak działa Portmaster.\n\nPodpowiedzi takie jak ta można znaleźć w całym Portmasterze. Przy niektórych podpowiedziach możesz poznać dany element lub funkcję, tak jak tutaj:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Tarcza stanu i panel",
      "content": "Tarcza daje ogólny przegląd stanu Portmastera. Jeśli zmieni kolor z zielonego na inny, poszukaj powiadomienia, które mówi, co się dzieje.\n\n__Kliknij tarczę, aby otworzyć panel.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Monitor sieci",
      "content": "Nadzoruj i badaj wszystko, co dzieje się na twoim urządzeniu.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Take the tour",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Ustawienia dla aplikacji",
      "content": "Konfiguruj ustawienia poszczególnych aplikacji, które nadpisują ustawienia globalne.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Take the tour",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "Mapa SPN",
      "content": "Zobacz mapę SPN i sprawdź, jak kierowane są twoje połączenia.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Ustawienia globalne",
      "content": "Konfiguruj globalne ustawienia Portmastera.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Take the tour",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Uzyskaj pomoc",
      "content": "Zgłoś błąd, skontaktuj się z pomocą techniczną lub przejrzyj rozszerzoną dokumentację Portmastera.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Open Page",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Wersja i narzędzia",
      "content": "Sprawdź wersję Portmastera i korzystaj ze specjalnych działań oraz narzędzi.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Wstrzymaj i wznów",
      "content": "Tymczasowo wyłącz ochronę i monitorowanie sieci w Portmasterze.\n\nWybierz wstrzymanie tylko SPN albo całkowite wyłączenie całej ochrony.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Zamknij i uruchom ponownie",
      "content": "Zamknij lub uruchom ponownie Portmastera.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Tryb interfejsu",
      "content": "Szybko zmień liczbę wyświetlanych ustawień i informacji.\n\nUkryte ustawienia nadal obowiązują. Po zamknięciu interfejsu użytkownika wraca on do ustawień domyślnych.\n",
      "buttons": [
        {
          "name": "Change Default UI Mode",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Stan Portmastera",
      "content": "Ta tarcza pokazuje bieżący stan Portmastera:\n\n- 🟢 wszystko jest w porządku\n- 🟡 coś jest nie tak, sprawdź to\n- 🔴 niebezpieczna sytuacja, reaguj natychmiast\n\nTen kod kolorów jest również wyświetlany jako część ikony w zasobniku systemowym.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Ocena sieci",
      "content": "Kontroluj swoją prywatność nawet podczas łączenia się z nowymi sieciami.\n\nW Portmasterze konfigurujesz ustawienia tak, aby były aktywne w jednym środowisku, a nie w innym, na przykład zezwalasz na wrażliwe połączenia w domu, ale nie w bibliotece publicznej.\n\nJedyne, co musisz zrobić, to zmienić ocenę sieci za każdym razem, gdy łączysz się z inną siecią.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Ocena sieci: Zaufana",
      "content": "Ufasz, że bieżąca sieć jest bezpieczna i cię chroni.\n\nPrzykłady:\n - twoja sieć domowa\n - sieć zaufanego znajomego\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Ocena sieci: Niezaufana",
      "content": "Nie ufasz bieżącej sieci i zastanawiasz się, czy zapewni ci bezpieczeństwo i prywatność.\n\nPrzykłady:\n - publiczne Wi-Fi w kawiarni, bibliotece, pociągu, hotelu, ...\n - sieć nietechnicznego krewnego\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Ocena sieci: Niebezpieczeństwo",
      "content": "Uważasz, że bieżąca sieć została zhakowana lub jest wobec ciebie w inny sposób wroga.\n\nPrzykłady:\n - w twojej sieci domowej dzieje się coś podejrzanego\n\n<small>_Uwaga: przy ocenie \"Niebezpieczeństwo\" Portmaster staje się bardzo ochronny. Może to zepsuć działanie aplikacji lub uczynić je bezużytecznymi._</small>\n"
    },
    "broadcast-info": {
      "title": "Powiadomienia rozgłoszeniowe",
      "content": "Powiadomienia rozgłoszeniowe to publiczne wiadomości pobierane przez Portmastera podczas sprawdzania aktualizacji.\n\nPortmaster decyduje następnie lokalnie, które wiadomości powinny zostać wyświetlone.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Dowiedz się więcej"
    },
    "dashboardIntro": {
      "title": "Panel",
      "content": "Panel daje pierwszy przegląd aktywnych funkcji Portmastera oraz tego, co dzieje się na twoim urządzeniu.\n\nO ile nie zaznaczono inaczej, wszystkie pokazane wykresy i statystyki opierają się na tym, co Portmaster zaobserwował w ciągu ostatnich 10 minut, i są odświeżane co 10 sekund.\n"
    },
    "networkMonitor": {
      "title": "Aktywność sieciowa",
      "content": "Nadzoruj wszystko, co dzieje się na twoim urządzeniu.\n\nPrzejrzyj wszystkie połączenia sieciowe wszystkich aplikacji i procesów, które były aktywne w ciągu ostatnich 10 minut. Kliknij dowolną aplikację lub proces, aby zbadać sprawę dalej.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Aktywność sieciowa",
      "content": "Monitoruj połączenia na bieżąco. Kliknij dowolne połączenie, aby zobaczyć szczegóły i podjąć działania.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Podsumowanie stanu</b>\n<br /><br />\nPogrupowane połączenia mają kolorowy pasek pokazujący łączną liczbę połączeń,\na także udział procentowy połączeń dozwolonych (zielony) i zablokowanych/nieudanych (szary).\n<br /><br />\nPojedyncze połączenie ma trzy stany:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Dozwolone</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Zablokowane</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Nieudane</b> <br />\n\nJeśli kółko jest pełne, twoje _bieżące_ ustawienia zezwoliły na połączenie lub je zablokowały.<br />\nJeśli kółko jest puste, _poprzednie_ ustawienia zezwoliły na połączenie lub je zablokowały.\nTwoje bieżące ustawienia mogą zdecydować inaczej.\n"
    },
    "globalSettings": {
      "title": "Ustawienia globalne",
      "content": "Tutaj możesz ustawić preferencje systemowe i skonfigurować domyślne reguły dla wszystkich swoich aplikacji i połączeń.\n\nŁatwo jest utworzyć bardziej rygorystyczny globalny zestaw reguł, a następnie utworzyć wyjątki w ustawieniach aplikacji, które nadpisują ustawienia globalne.\n"
    },
    "appsTitle": {
      "title": "Przegląd aplikacji",
      "content": "Wszystkie aplikacje lub procesy, które Portmaster zaobserwował jako aktywne w sieci, są tutaj wymienione i można je tutaj konfigurować.\n\nAplikacje są podzielone na kategorie i pojawiają się tylko raz:\n\n- **Aktywne:** aplikacje, które są obecnie aktywne i widoczne w monitorze sieci\n- **Ostatnio używane:** aplikacje, które były aktywne w ciągu ostatniego tygodnia\n- **Ostatnio edytowane:** aplikacje, których ustawienia zostały edytowane w ciągu ostatniego tygodnia\n- **Inne:** wszystkie pozostałe aplikacje\n"
    },
    "appSettings": {
      "title": "Ustawienia aplikacji",
      "content": "Tutaj możesz skonfigurować ustawienia specyficzne dla aplikacji, które nadpisują ustawienia globalne.\n\nŁatwo jest utworzyć bardziej rygorystyczny globalny zestaw reguł, a następnie utworzyć wyjątki w ustawieniach aplikacji, które nadpisują ustawienia globalne.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Tryb wyświetlania",
      "content": "Szybko zmień, które ustawienia są wyświetlane:\n\n**Pokaż aktywne:**<br>\nPokazuj tylko ustawienia specyficzne dla aplikacji, które nadpisują ustawienia globalne.\n\n**Pokaż wszystkie:**<br>\nPokazuj wszystkie ustawienia. Ustawienia specyficzne dla aplikacji, które nadpisują ustawienia globalne, są wyróżnione.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Szybka zmiana najważniejszych ustawień",
      "content": "__Blokuj połączenia__\n\nUstaw domyślne działanie, gdy nic innego nie zezwala na połączenie wychodzące ani go nie blokuje.\n\nJeśli inne ustawienia mogą to nadpisać, żółta kropka obok przełącznika poinformuje cię o możliwych wyjątkach.\n\n__SPN__\n\nSzybko włącz lub wyłącz SPN dla tej aplikacji.\n\nJeśli inne ustawienia mogą to nadpisać, żółta kropka obok przełącznika poinformuje cię o możliwych wyjątkach.\n\n__Zachowaj historię__\n\nZapisuj połączenia w bazie danych (na dysku), aby móc je później przeglądać i przeszukiwać.\n\nZastosowanie zmian do wszystkich połączeń może zająć kilka minut.\n"
    },
    "support-page-related-issues": {
      "title": "Lokalne wyszukiwanie problemów",
      "content": "Publiczne problemy są wyszukiwane tylko lokalnie, więc żadne dane nie opuszczają twojego urządzenia, dopóki sam tak nie zdecydujesz.\n\nPubliczne problemy z GitHuba są pobierane przez nasz system pomocy technicznej, aby uniknąć ujawnienia GitHuba.\n"
    },
    "spn": {
      "title": "Safing Privacy Network",
      "content": "Safing Privacy Network (SPN) to dodatek do Portmastera, który chroni twoją tożsamość\ni ruch internetowy przed wścibskimi oczami. Rozkłada twoje połączenia na wiele serwerów,\ndzięki czemu masz dostęp do internetu z wielu miejsc jednocześnie i możesz skutecznie\nukryć swoje ślady.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Dowiedz się więcej"
    },
    "process-tags": {
      "title": "Tagi procesów",
      "content": "Tagi zawierają specjalne metadane procesów i są zbierane przez Portmastera. Możesz używać tych tagów we wzorcach (fingerprint), aby lepiej dopasowywać procesy, co w przeciwnym razie byłoby znacznie trudniejsze lub niemożliwe do poprawnego dopasowania."
    }
  },
  "pt-BR": {
    "myKey": {
      "title": "Exemplo de dica",
      "content": "Este é o conteúdo formatado em Markdown.\n\nEste é um recurso novo e incrível que você vai adorar!\nEle até suporta recursos de Markdown, como:\n- listas ordenadas\n- com vários itens\n\nE emojis :rocket:\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Quero ver!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Olá!",
      "content": "Obrigado por instalar o Portmaster.\n"
    },
    "intro": {
      "title": "Dicas do Portmaster",
      "content": "Abra as dicas para aprender como o Portmaster funciona.\n\nDicas como esta aparecem em todo o Portmaster. Com algumas dicas você pode fazer um tour por um elemento ou recurso, assim:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Escudo de status e painel",
      "content": "O escudo oferece uma visão geral do status do Portmaster. Se ele ficar de qualquer outra cor que não seja verde, procure uma notificação que explique o que está acontecendo.\n\n__Clique no escudo para abrir o painel.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Monitor de rede",
      "content": "Acompanhe e investigue tudo o que acontece no seu dispositivo.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Fazer o tour",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Configurações por aplicativo",
      "content": "Configure ajustes por aplicativo que substituem o padrão global.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Fazer o tour",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "Mapa da SPN",
      "content": "Veja o mapa da SPN e descubra como suas conexões são roteadas.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Configurações globais",
      "content": "Configure as definições globais do Portmaster.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Fazer o tour",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Obter ajuda",
      "content": "Relate um bug, fale com o suporte ou consulte a documentação completa do Portmaster.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Abrir página",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Versão e ferramentas",
      "content": "Veja a versão do Portmaster e use ações e ferramentas especiais.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Pausar e retomar",
      "content": "Desative temporariamente a proteção e o monitoramento de rede do Portmaster.\n\nEscolha pausar apenas a SPN ou desativar toda a proteção por completo.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Encerrar e reiniciar",
      "content": "Encerre ou reinicie o Portmaster.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Modo da interface",
      "content": "Altere rapidamente a quantidade de configurações e informações exibidas.\n\nAs configurações ocultas continuam em vigor. Ao fechar a interface, o modo volta ao padrão.\n",
      "buttons": [
        {
          "name": "Alterar modo de interface padrão",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Status do Portmaster",
      "content": "Este escudo mostra o estado atual do Portmaster:\n\n- 🟢 tudo certo\n- 🟡 algo está errado, investigue por favor\n- 🔴 situação perigosa, aja imediatamente\n\nEsse código de cores também aparece no ícone da bandeja do sistema.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Classificação da rede",
      "content": "Controle sua privacidade mesmo ao se conectar a novas redes.\n\nNo Portmaster você define configurações que ficam ativas em um ambiente mas não em outro, como permitir conexões sensíveis em casa mas não na biblioteca pública.\n\nA única coisa que você precisa fazer é mudar a classificação da rede sempre que se conectar a uma rede diferente.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Classificação da rede: confiável",
      "content": "Você confia que a rede atual é segura e protege você.\n\nExemplos:\n - sua rede de casa\n - a rede de um amigo de confiança\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Classificação da rede: não confiável",
      "content": "Você não confia na rede atual e duvida que ela mantenha sua segurança e privacidade.\n\nExemplos:\n - o Wi-Fi público de uma cafeteria, de uma biblioteca, de um trem, de um hotel…\n - a rede de um parente que não entende de tecnologia\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Classificação da rede: perigo",
      "content": "Você acha que a rede atual foi invadida ou é hostil a você de alguma forma.\n\nExemplos:\n - algo suspeito está acontecendo na sua rede de casa\n\n<small>_Observação: com a classificação «perigo» o Portmaster fica muito protetor. Isso pode quebrar a funcionalidade dos aplicativos ou torná-los inutilizáveis._</small>\n"
    },
    "broadcast-info": {
      "title": "Notificações de transmissão",
      "content": "As notificações de transmissão são mensagens públicas baixadas pelo Portmaster ao verificar se há atualizações.\n\nO Portmaster então decide localmente quais mensagens devem ser exibidas.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Saiba mais"
    },
    "dashboardIntro": {
      "title": "Painel",
      "content": "O painel oferece uma primeira visão geral dos recursos ativos do Portmaster e do que está acontecendo no seu dispositivo.\n\nSalvo indicação em contrário, todos os gráficos e estatísticas exibidos se baseiam nos últimos 10 minutos e são atualizados a cada 10 segundos.\n"
    },
    "networkMonitor": {
      "title": "Atividade de rede",
      "content": "Acompanhe tudo o que acontece no seu dispositivo.\n\nVeja todas as conexões de rede de todos os aplicativos e processos ativos nos últimos 10 minutos. Clique em qualquer aplicativo ou processo para investigar mais a fundo.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Atividade de rede",
      "content": "Acompanhe as conexões conforme elas acontecem. Clique em qualquer conexão para ver detalhes e agir.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Resumo do status</b>\n<br /><br />\nAs conexões agrupadas têm uma barra colorida que mostra o total de conexões,\nbem como a porcentagem entre as conexões permitidas (verde) e as bloqueadas ou com falha (cinza).\n<br /><br />\nUma conexão individual tem três estados:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Permitida</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Bloqueada</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Com falha</b> <br />\n\nSe o círculo estiver cheio, suas configurações _atuais_ permitiram ou bloquearam a conexão.<br />\nSe o círculo estiver vazio, configurações _anteriores_ permitiram ou bloquearam a conexão.\nSuas configurações atuais podem decidir de forma diferente.\n"
    },
    "globalSettings": {
      "title": "Configurações globais",
      "content": "Aqui você define preferências para todo o sistema e configura regras padrão para todos os seus aplicativos e conexões.\n\nÉ fácil criar um conjunto de regras globais mais rígido e depois criar exceções nas configurações dos aplicativos, que substituem o padrão global.\n"
    },
    "appsTitle": {
      "title": "Visão geral dos aplicativos",
      "content": "Todos os aplicativos ou processos que o Portmaster viu ativos na rede são listados aqui e podem ser configurados.\n\nOs aplicativos são categorizados e aparecem apenas uma vez:\n\n- **Ativos:** aplicativos que estão ativos agora e visíveis no monitor de rede\n- **Usados recentemente:** aplicativos que estiveram ativos em algum momento da última semana\n- **Editados recentemente:** aplicativos cujas configurações foram alteradas na última semana\n- **Outros:** todos os outros aplicativos\n"
    },
    "appSettings": {
      "title": "Configurações do aplicativo",
      "content": "Aqui você configura opções específicas do aplicativo que substituem as configurações globais.\n\nÉ fácil criar um conjunto de regras globais mais rígido e depois criar exceções nas configurações do aplicativo, que substituem o padrão global.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Modo de exibição",
      "content": "Altere rapidamente quais configurações são exibidas:\n\n**Ver ativos:**<br>\nMostrar apenas as configurações específicas do aplicativo que substituem o padrão global.\n\n**Ver todas:**<br>\nMostrar todas as configurações. As configurações específicas do aplicativo que substituem o padrão global ficam destacadas.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Alterar rapidamente as configurações mais importantes",
      "content": "__Bloquear conexões__\n\nDefina a ação padrão para quando nada mais permitir ou bloquear uma conexão de saída.\n\nQuando outras configurações puderem sobrescrever isso, um ponto amarelo ao lado do interruptor informa possíveis exceções.\n\n__SPN__\n\nAtive ou desative rapidamente a SPN para este aplicativo.\n\nQuando outras configurações puderem sobrescrever isso, um ponto amarelo ao lado do interruptor informa possíveis exceções.\n\n__Manter histórico__\n\nSalve as conexões em um banco de dados (no disco) para vê-las e pesquisá-las depois.\n\nAs alterações podem levar alguns minutos para serem aplicadas a todas as conexões.\n"
    },
    "support-page-related-issues": {
      "title": "Busca local de problemas",
      "content": "Os problemas públicos são pesquisados apenas localmente, então nenhum dado sai do seu dispositivo até você decidir.\n\nOs problemas públicos do GitHub são baixados pelo nosso sistema de suporte para evitar exposição ao GitHub.\n"
    },
    "spn": {
      "title": "Safing Privacy Network",
      "content": "A Safing Privacy Network (SPN) é um complemento do Portmaster que protege sua identidade\ne seu tráfego de Internet de olhares curiosos. Ela distribui suas conexões por vários servidores,\npermitindo que você acesse a Internet de muitos lugares ao mesmo tempo para esconder\nefetivamente seus rastros.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Saiba mais"
    },
    "process-tags": {
      "title": "Etiquetas de processo",
      "content": "As etiquetas contêm metadados especiais dos processos e são coletadas pelo Portmaster. Você pode usar essas etiquetas nas impressões digitais (fingerprints) para identificar melhor os processos, o que de outra forma seria bem mais difícil ou impossível de fazer corretamente."
    }
  },
  "ro": {
    "myKey": {
      "title": "Exemplu Tipup",
      "content": "Acesta este conținut formatat în Markdown.\n\nAceasta este o funcție nouă super tare, care îți va plăcea!\nSuportă chiar și funcții Markdown precum:\n- liste ordonate\n- cu mai multe elemente\n\nȘi emoji :rocket:\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Arată-mi!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Salut!",
      "content": "Mulțumim că ai instalat Portmaster.\n"
    },
    "intro": {
      "title": "Sfaturi Portmaster",
      "content": "Deschide sfaturile pentru a afla cum funcționează Portmaster.\n\nSfaturi ca acesta se găsesc în tot Portmaster. Cu unele sfaturi poți face un tur al unui element sau al unei funcții, astfel:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Scutul de stare și panoul de control",
      "content": "Scutul îți oferă o privire de ansamblu asupra stării Portmaster. Dacă devine orice altă culoare decât verde, caută o notificare care îți spune ce se întâmplă.\n\n__Fă clic pe scut pentru a deschide panoul de control.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Monitorul de rețea",
      "content": "Supraveghează și investighează tot ce se întâmplă pe dispozitivul tău.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Începe turul",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Setări per aplicație",
      "content": "Configurează setări per aplicație care suprascriu valoarea globală implicită.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Începe turul",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "Harta SPN",
      "content": "Vezi harta SPN și cum îți sunt direcționate conexiunile.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Setări globale",
      "content": "Configurează setările globale ale Portmaster.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Începe turul",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Obține ajutor",
      "content": "Raportează o eroare, contactează suportul sau consultă documentația extinsă Portmaster.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Deschide pagina",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Versiune și instrumente",
      "content": "Vezi versiunea Portmaster și folosește acțiuni și instrumente speciale.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Pauză și reluare",
      "content": "Dezactivează temporar protecția Portmaster și monitorizarea rețelei.\n\nAlege să pui în pauză doar SPN sau să dezactivezi complet toată protecția.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Oprire și repornire",
      "content": "Oprește sau repornește Portmaster.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Modul interfeței",
      "content": "Schimbă rapid cantitatea de setări și informații afișate.\n\nSetările ascunse sunt încă active. După închiderea interfeței utilizator, modul revine la cel implicit.\n",
      "buttons": [
        {
          "name": "Schimbă modul implicit al interfeței",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Starea Portmaster",
      "content": "Acest scut îți arată starea actuală a Portmaster:\n\n- 🟢 totul este în regulă\n- 🟡 ceva nu este în regulă, te rugăm să investighezi\n- 🔴 stare periculoasă, reacționează imediat\n\nAcest cod de culori este afișat și ca parte a pictogramei din zona de notificare.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Evaluarea rețelei",
      "content": "Controlează-ți confidențialitatea chiar și atunci când te conectezi la rețele noi.\n\nÎn Portmaster configurezi setări care să fie active într-un mediu, dar nu în altul, cum ar fi să permiți conexiuni sensibile acasă, dar nu la biblioteca publică.\n\nSingurul lucru pe care trebuie să îl faci este să schimbi evaluarea rețelei ori de câte ori te conectezi la o altă rețea.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Evaluarea rețelei: de încredere",
      "content": "Ai încredere că rețeaua actuală este sigură și te protejează.\n\nExemple:\n - rețeaua ta de acasă\n - rețeaua unor prieteni de încredere\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Evaluarea rețelei: fără încredere",
      "content": "Nu ai încredere în rețeaua actuală și te întrebi dacă te va ține în siguranță și cu confidențialitate.\n\nExemple:\n - WiFi public dintr-o cafenea, o bibliotecă, un tren, un hotel, ...\n - rețeaua unei rude care nu se pricepe la tehnologie\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Evaluarea rețelei: pericol",
      "content": "Crezi că rețeaua actuală este spartă sau altfel ostilă față de tine.\n\nExemple:\n - se întâmplă ceva suspect în rețeaua ta de acasă\n\n<small>_Notă: la evaluarea „Pericol”, Portmaster devine foarte protector. Acest lucru poate strica funcționalitatea aplicațiilor sau le poate face inutilizabile._</small>\n"
    },
    "broadcast-info": {
      "title": "Notificări de difuzare",
      "content": "Notificările de difuzare sunt mesaje publice descărcate de Portmaster când verifică actualizările.\n\nPortmaster decide apoi local ce mesaje ar trebui afișate.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Află mai multe"
    },
    "dashboardIntro": {
      "title": "Panoul de control",
      "content": "Panoul de control îți oferă o primă privire de ansamblu asupra funcțiilor active ale Portmaster și asupra a ceea ce se întâmplă pe dispozitivul tău.\n\nDacă nu se specifică altfel, toate graficele și statisticile afișate se bazează pe ce a văzut Portmaster în ultimele 10 minute și sunt actualizate la fiecare 10 secunde.\n"
    },
    "networkMonitor": {
      "title": "Activitatea rețelei",
      "content": "Supraveghează tot ce se întâmplă pe dispozitivul tău.\n\nVezi toate conexiunile de rețea ale tuturor aplicațiilor și proceselor care au fost active în ultimele 10 minute. Fă clic pe orice aplicație sau proces pentru a investiga mai departe.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Activitatea rețelei",
      "content": "Monitorizează conexiunile pe măsură ce apar. Fă clic pe orice conexiune pentru a vedea detalii și a acționa.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Rezumatul stării</b>\n<br /><br />\nConexiunile grupate au o bară colorată care arată numărul total de conexiuni,\nprecum și procentul dintre conexiunile permise (verde) și cele blocate/eșuate (gri).\n<br /><br />\nO conexiune individuală are trei stări:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Permisă</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Blocată</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Eșuată</b> <br />\n\nDacă cercul este plin, setările tale _actuale_ au permis sau au blocat conexiunea.<br />\nDacă cercul este gol, setările _anterioare_ au permis sau au blocat conexiunea.\nSetările tale actuale ar putea decide altfel.\n"
    },
    "globalSettings": {
      "title": "Setări globale",
      "content": "Aici poți stabili preferințe la nivel de sistem și configura reguli implicite pentru toate aplicațiile și conexiunile tale.\n\nEste ușor să creezi un set de reguli globale mai strict și apoi să creezi excepții în setările aplicațiilor, care suprascriu valoarea globală implicită.\n"
    },
    "appsTitle": {
      "title": "Prezentarea generală a aplicațiilor",
      "content": "Toate aplicațiile sau procesele pe care Portmaster le-a văzut active în rețea sunt listate aici și pot fi configurate.\n\nAplicațiile sunt categorisite și apar o singură dată:\n\n- **Active:** aplicații care sunt active acum și vizibile în Monitorul de rețea\n- **Utilizate recent:** aplicații care au fost active la un moment dat în ultima săptămână\n- **Editate recent:** aplicații ale căror setări au fost modificate în ultima săptămână\n- **Altele:** toate celelalte aplicații\n"
    },
    "appSettings": {
      "title": "Setările aplicației",
      "content": "Aici poți configura setări specifice aplicației care suprascriu setările globale.\n\nEste ușor să creezi un set de reguli globale mai strict și apoi să creezi excepții în setările aplicațiilor, care suprascriu valoarea globală implicită.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Mod de afișare",
      "content": "Schimbă rapid ce setări sunt afișate:\n\n**Vezi active:**<br>\nAfișează doar setările specifice aplicației care suprascriu valoarea globală implicită.\n\n**Vezi toate:**<br>\nAfișează toate setările. Setările specifice aplicației care suprascriu valoarea globală implicită sunt evidențiate.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Schimbă rapid cele mai importante setări",
      "content": "__Blochează conexiunile__\n\nSetează acțiunea implicită pentru cazul în care nimic altceva nu permite sau nu blochează o conexiune de ieșire.\n\nCând alte setări ar putea suprascrie aceasta, un punct galben lângă comutator te informează despre posibilele excepții.\n\n__SPN__\n\nActivează sau dezactivează rapid SPN pentru această aplicație.\n\nCând alte setări ar putea suprascrie aceasta, un punct galben lângă comutator te informează despre posibilele excepții.\n\n__Păstrează istoricul__\n\nSalvează conexiunile într-o bază de date (pe disc) pentru a le putea vedea și căuta mai târziu.\n\nModificările pot dura câteva minute până se aplică tuturor conexiunilor.\n"
    },
    "support-page-related-issues": {
      "title": "Căutare locală a problemelor",
      "content": "Problemele publice sunt căutate doar local, astfel încât nicio dată nu părăsește dispozitivul până nu decizi tu.\n\nProblemele publice de pe GitHub sunt descărcate prin sistemul nostru de suport pentru a evita expunerea la GitHub.\n"
    },
    "spn": {
      "title": "Safing Privacy Network",
      "content": "Safing Privacy Network (SPN) este un supliment Portmaster care îți protejează identitatea\nși traficul de internet de ochii curioși. Îți împrăștie conexiunile pe mai multe servere,\npermițându-ți să accesezi internetul din multe locuri deodată pentru a-ți ascunde\neficient urmele.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Află mai multe"
    },
    "process-tags": {
      "title": "Etichetele proceselor",
      "content": "Etichetele conțin metadate speciale ale proceselor și sunt colectate de Portmaster. Poți folosi aceste etichete în amprente pentru a potrivi mai bine procesele, ceea ce altfel ar fi mult mai dificil sau imposibil de potrivit corect."
    }
  },
  "ru": {
    "myKey": {
      "title": "Пример подсказки",
      "content": "Это контент в формате Markdown.\n\nЭто супер крутая новая фича, которая вам понравится!\nОна даже поддерживает Markdown:\n- упорядоченные списки\n- с несколькими элементами\n\nИ :rocket: эмодзи\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Покажи!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Привет!",
      "content": "Спасибо за установку Portmaster.\n"
    },
    "intro": {
      "title": "Подсказки Portmaster",
      "content": "Откройте подсказки, чтобы узнать как работает Portmaster.\n\nТакие подсказки можно найти по всему Portmaster. С некоторыми подсказками вы можете пройти тур по элементу или функции:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Щит статуса и Панель управления",
      "content": "Щит даёт общий обзор состояния Portmaster. Если он станет любого цвета кроме зелёного, ищите уведомление, которое объяснит что происходит.\n\n__Нажмите на щит, чтобы открыть панель управления.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Монитор сети",
      "content": "Наблюдайте и исследуйте всё, что происходит на вашем устройстве.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Пройти тур",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Настройки приложений",
      "content": "Настройте параметры для каждого приложения, которые переопределяют глобальные настройки.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Пройти тур",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "Карта SPN",
      "content": "Просматривайте карту SPN и видите как маршрутизируются ваши соединения.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Глобальные настройки",
      "content": "Настройте глобальные параметры Portmaster.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Пройти тур",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Помощь",
      "content": "Сообщите об ошибке, свяжитесь с поддержкой или просмотрите документацию Portmaster.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Открыть страницу",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Версия и инструменты",
      "content": "Просмотрите версию Portmaster и используйте специальные действия и инструменты.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Пауза и возобновление",
      "content": "Временно отключите защиту и мониторинг сети Portmaster.\n\nВыберите приостановку только SPN или отключите всю защиту полностью.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Выключение и перезапуск",
      "content": "Выключите или перезапустите Portmaster.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Режим интерфейса",
      "content": "Быстро изменяйте количество отображаемых настроек и информации.\n\nСкрытые настройки всё ещё действуют. После закрытия интерфейса режим возвращается к значению по умолчанию.\n",
      "buttons": [
        {
          "name": "Изменить режим по умолчанию",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Статус Portmaster",
      "content": "Этот щит показывает текущее состояние Portmaster:\n\n- 🟢 всё в порядке\n- 🟡 что-то не так, требуется внимание\n- 🔴 опасное состояние, требуется немедленная реакция\n\nЭтот цветовой код также отображается в иконке в системном трее.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Рейтинг сети",
      "content": "Контролируйте свою конфиденциальность даже при подключении к новым сетям.\n\nВ Portmaster вы настраиваете параметры, которые активны в одной среде, но не в другой — например, разрешаете конфиденциальные соединения дома, но не в публичной библиотеке.\n\nВсё, что вам нужно делать — это менять рейтинг сети при подключении к другой сети.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Рейтинг сети: Доверенная",
      "content": "Вы доверяете текущей сети и считаете её безопасной.\n\nПримеры:\n - ваша домашняя сеть\n - сеть доверенных друзей\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Рейтинг сети: Недоверенная",
      "content": "Вы не доверяете текущей сети и сомневаетесь в её безопасности и конфиденциальности.\n\nПримеры:\n - публичный WiFi в кафе, библиотеке, поезде, отеле...\n - сеть родственника, не разбирающегося в технологиях\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Рейтинг сети: Опасная",
      "content": "Вы считаете, что текущая сеть взломана или иным образом враждебна к вам.\n\nПримеры:\n - что-то подозрительное происходит в вашей домашней сети\n\n<small>_Примечание: При рейтинге \"Опасная\" Portmaster становится очень защитным. Это может нарушить работу приложений или сделать их бесполезными._</small>\n"
    },
    "broadcast-info": {
      "title": "Широковещательные уведомления",
      "content": "Широковещательные уведомления — это публичные сообщения, загружаемые Portmaster при проверке обновлений.\n\nЗатем Portmaster локально решает, какие сообщения следует отображать.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Узнать больше"
    },
    "dashboardIntro": {
      "title": "Панель управления",
      "content": "Панель управления даёт первый обзор активных функций Portmaster и того, что происходит на вашем устройстве.\n\nЕсли не указано иное, все графики и статистика основаны на данных за последние 10 минут и обновляются каждые 10 секунд.\n"
    },
    "networkMonitor": {
      "title": "Сетевая активность",
      "content": "Наблюдайте за всем, что происходит на вашем устройстве.\n\nСмотрите все сетевые соединения всех приложений и процессов, которые были активны за последние 10 минут. Нажмите на любое приложение или процесс для детального изучения.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Сетевая активность",
      "content": "Отслеживайте соединения по мере их появления. Нажмите на любое соединение, чтобы просмотреть детали и предпринять действия.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Сводка статуса</b>\n<br /><br />\nСгруппированные соединения имеют цветную полосу, показывающую общее количество соединений и процентное соотношение между разрешёнными (зелёный) и заблокированными/неудачными (серый).\n<br /><br />\nОтдельное соединение имеет три состояния:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Разрешено</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Заблокировано</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Ошибка</b> <br />\n\nЕсли кружок заполнен, ваши _текущие_ настройки разрешили или заблокировали соединение.<br />\nЕсли кружок пустой, _предыдущие_ настройки разрешили или заблокировали соединение.\nВаши текущие настройки могут решить иначе.\n"
    },
    "globalSettings": {
      "title": "Глобальные настройки",
      "content": "Здесь вы можете установить общесистемные предпочтения и настроить правила по умолчанию для всех приложений и соединений.\n\nЛегко создать более строгий глобальный набор правил, а затем создать исключения в настройках приложения, которые переопределяют глобальные значения по умолчанию.\n"
    },
    "appsTitle": {
      "title": "Обзор приложений",
      "content": "Все приложения или процессы, которые Portmaster видел активными в сети, перечислены здесь и могут быть настроены.\n\nПриложения категоризированы и появляются только один раз:\n\n- **Активные:** приложения, которые сейчас активны и видны в Мониторе сети\n- **Недавно использованные:** приложения, которые были активны в течение последней недели\n- **Недавно изменённые:** приложения, настройки которых изменялись в течение последней недели\n- **Другие:** все остальные приложения\n"
    },
    "appSettings": {
      "title": "Настройки приложения",
      "content": "Здесь вы можете настроить параметры конкретного приложения, которые переопределяют глобальные настройки.\n\nЛегко создать более строгий глобальный набор правил, а затем создать исключения в настройках приложения.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Режим отображения",
      "content": "Быстро меняйте, какие настройки отображаются:\n\n**Показать активные:**<br>\nПоказывать только настройки приложения, которые переопределяют глобальные значения.\n\n**Показать все:**<br>\nПоказать все настройки. Настройки приложения, которые переопределяют глобальные значения, выделены.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Быстрое изменение важных настроек",
      "content": "__Блокировать соединения__\n\nУстановите действие по умолчанию, когда ничто другое не разрешает и не блокирует исходящее соединение.\n\nКогда другие настройки могут переопределить это, жёлтая точка рядом с переключателем сообщит о возможных исключениях.\n\n__SPN__\n\nБыстро включите или отключите SPN для этого приложения.\n\nКогда другие настройки могут переопределить это, жёлтая точка рядом с переключателем сообщит о возможных исключениях.\n\n__Сохранять историю__\n\nСохраняйте соединения в базе данных (на диске), чтобы просматривать и искать их позже.\n\nИзменения могут занять несколько минут для применения ко всем соединениям.\n"
    },
    "support-page-related-issues": {
      "title": "Локальный поиск проблем",
      "content": "Публичные проблемы ищутся только локально, поэтому никакие данные не покидают ваше устройство, пока вы не решите иначе.\n\nПубличные GitHub issues загружаются через нашу систему поддержки, чтобы предотвратить раскрытие данных GitHub.\n"
    },
    "spn": {
      "title": "Сеть конфиденциальности Safing",
      "content": "Сеть конфиденциальности Safing (SPN) — это дополнение к Portmaster, которое защищает вашу личность\nи интернет-трафик от посторонних глаз. Она распределяет ваши соединения по нескольким серверам,\nпозволяя вам выходить в интернет из множества мест одновременно, чтобы эффективно скрыть\nваши следы.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Узнать больше"
    },
    "process-tags": {
      "title": "Теги процессов",
      "content": "Теги содержат специальные метаданные процессов и собираются Portmaster. Вы можете использовать эти теги в отпечатках для лучшего сопоставления процессов, которые иначе было бы сложно или невозможно правильно идентифицировать."
    }
  },
  "sv": {
    "myKey": {
      "title": "Tipup-exempel",
      "content": "Detta är innehåll formaterat i Markdown.\n\nDet här är en supercool ny funktion som du kommer att älska!\nDen stöder till och med Markdown-funktioner som:\n- ordnade listor\n- med flera poster\n\nOch :rocket: emojis\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Visa mig!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Hej där!",
      "content": "Tack för att du installerade Portmaster.\n"
    },
    "intro": {
      "title": "Portmaster-tips",
      "content": "Öppna tipsen för att lära dig hur Portmaster fungerar.\n\nTips som det här finns överallt i Portmaster. Med vissa tips kan du göra en rundtur i ett element eller en funktion, så här:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Statusköld och instrumentpanel",
      "content": "Skölden ger dig en överblick över Portmasters status. Om den får någon annan färg än grön, leta efter en avisering som berättar vad som händer.\n\n__Klicka på skölden för att öppna instrumentpanelen.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Nätverksövervakning",
      "content": "Övervaka och undersök allt som händer på din enhet.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Ta rundturen",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Inställningar per app",
      "content": "Konfigurera inställningar per app som åsidosätter det globala standardvärdet.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Ta rundturen",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "SPN-karta",
      "content": "Visa SPN-kartan och se hur dina anslutningar dirigeras.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Globala inställningar",
      "content": "Konfigurera globala Portmaster-inställningar.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Ta rundturen",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Få hjälp",
      "content": "Rapportera en bugg, kontakta supporten eller visa den utökade Portmaster-dokumentationen.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Öppna sidan",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Version och verktyg",
      "content": "Visa Portmasters version och använd särskilda åtgärder och verktyg.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Pausa och återuppta",
      "content": "Inaktivera tillfälligt Portmasters skydd och nätverksövervakning.\n\nVälj att bara pausa SPN eller att stänga av allt skydd helt.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Stäng av och starta om",
      "content": "Stäng av eller starta om Portmaster.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Gränssnittsläge",
      "content": "Ändra snabbt mängden inställningar och information som visas.\n\nDolda inställningar gäller fortfarande. När du stänger användargränssnittet återgår det till standard.\n",
      "buttons": [
        {
          "name": "Ändra standardläge för gränssnittet",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Portmaster-status",
      "content": "Den här skölden visar Portmasters aktuella tillstånd:\n\n- 🟢 allt är bra\n- 🟡 något står inte rätt till, undersök det\n- 🔴 farligt tillstånd, agera omedelbart\n\nDen här färgkoden visas också som en del av ikonen i aktivitetsfältet.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Nätverksbedömning",
      "content": "Styr din integritet även när du ansluter till nya nätverk.\n\nI Portmaster konfigurerar du inställningar som ska vara aktiva i en miljö men inte i en annan, till exempel att tillåta känsliga anslutningar hemma men inte på folkbiblioteket.\n\nDet enda du behöver göra är att ändra nätverksbedömningen när du ansluter till ett annat nätverk.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Nätverksbedömning: betrodd",
      "content": "Du litar på att det aktuella nätverket är säkert och skyddar dig.\n\nExempel:\n - ditt hemnätverk\n - nätverket hos betrodda vänner\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Nätverksbedömning: obetrodd",
      "content": "Du litar inte på det aktuella nätverket och ifrågasätter om det håller dig säker och privat.\n\nExempel:\n - offentligt WiFi på ett kafé, ett bibliotek, ett tåg, ett hotell, ...\n - nätverket hos en släkting som inte är tekniskt kunnig\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Nätverksbedömning: fara",
      "content": "Du tror att det aktuella nätverket är hackat eller på annat sätt fientligt mot dig.\n\nExempel:\n - något misstänkt pågår i ditt hemnätverk\n\n<small>_Obs: Vid bedömningen ”Fara” blir Portmaster mycket beskyddande. Detta kan bryta funktionaliteten hos appar eller göra dem oanvändbara._</small>\n"
    },
    "broadcast-info": {
      "title": "Sändningsaviseringar",
      "content": "Sändningsaviseringar är offentliga meddelanden som Portmaster hämtar när den söker efter uppdateringar.\n\nPortmaster avgör sedan lokalt vilka meddelanden som ska visas.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Läs mer"
    },
    "dashboardIntro": {
      "title": "Instrumentpanel",
      "content": "Instrumentpanelen ger dig en första överblick över Portmasters aktiva funktioner och vad som händer på din enhet.\n\nOm inget annat anges baseras alla diagram och all statistik som visas på vad Portmaster har sett under de senaste 10 minuterna och uppdateras var 10:e sekund.\n"
    },
    "networkMonitor": {
      "title": "Nätverksaktivitet",
      "content": "Övervaka allt som händer på din enhet.\n\nTitta på alla nätverksanslutningar från alla appar och processer som var aktiva under de senaste 10 minuterna. Klicka på en app eller process för att undersöka närmare.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Nätverksaktivitet",
      "content": "Övervaka anslutningar när de sker. Klicka på en anslutning för att visa detaljer och vidta åtgärder.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Statussammanfattning</b>\n<br /><br />\nGrupperade anslutningar har ett färgat fält som visar det totala antalet anslutningar,\nsamt andelen mellan tillåtna (gröna) och blockerade/misslyckade anslutningar (grå).\n<br /><br />\nEn enskild anslutning har tre tillstånd:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Tillåten</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Blockerad</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Misslyckad</b> <br />\n\nOm cirkeln är fylld tillät eller blockerade dina _aktuella_ inställningar anslutningen.<br />\nOm cirkeln är tom tillät eller blockerade _tidigare_ inställningar anslutningen.\nDina aktuella inställningar kan besluta annorlunda.\n"
    },
    "globalSettings": {
      "title": "Globala inställningar",
      "content": "Här kan du ange systemomfattande inställningar och konfigurera standardregler för alla dina appar och anslutningar.\n\nDet är enkelt att skapa en striktare global regeluppsättning och sedan skapa undantag i appinställningarna, som åsidosätter det globala standardvärdet.\n"
    },
    "appsTitle": {
      "title": "Appöversikt",
      "content": "Alla appar eller processer som Portmaster såg vara aktiva i nätverket listas här och kan konfigureras.\n\nAppar kategoriseras och visas bara en gång:\n\n- **Aktiva:** appar som är aktiva just nu och synliga i Nätverksövervakningen\n- **Nyligen använda:** appar som var aktiva någon gång under den senaste veckan\n- **Nyligen redigerade:** appar vars inställningar redigerades under den senaste veckan\n- **Övriga:** alla andra appar\n"
    },
    "appSettings": {
      "title": "Appinställningar",
      "content": "Här kan du konfigurera appspecifika inställningar som åsidosätter de globala inställningarna.\n\nDet är enkelt att skapa en striktare global regeluppsättning och sedan skapa undantag i appinställningarna, som åsidosätter det globala standardvärdet.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Visningsläge",
      "content": "Ändra snabbt vilka inställningar som visas:\n\n**Visa aktiva:**<br>\nVisa bara appspecifika inställningar som åsidosätter det globala standardvärdet.\n\n**Visa alla:**<br>\nVisa alla inställningar. Appspecifika inställningar som åsidosätter det globala standardvärdet markeras.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Ändra snabbt de viktigaste inställningarna",
      "content": "__Blockera anslutningar__\n\nAnge standardåtgärden för när inget annat tillåter eller blockerar en utgående anslutning.\n\nNär andra inställningar kan skriva över detta informerar en gul prick bredvid reglaget om möjliga undantag.\n\n__SPN__\n\nAktivera eller inaktivera snabbt SPN för den här appen.\n\nNär andra inställningar kan skriva över detta informerar en gul prick bredvid reglaget om möjliga undantag.\n\n__Behåll historik__\n\nSpara anslutningar i en databas (på disk) för att kunna visa och söka i dem senare.\n\nÄndringar kan ta några minuter innan de tillämpas på alla anslutningar.\n"
    },
    "support-page-related-issues": {
      "title": "Lokal sökning bland ärenden",
      "content": "Offentliga ärenden genomsöks bara lokalt, så inga data lämnar din enhet förrän du bestämmer det.\n\nDe offentliga GitHub-ärendena hämtas via vårt supportsystem för att undvika exponering mot GitHub.\n"
    },
    "spn": {
      "title": "Safing Privacy Network",
      "content": "Safing Privacy Network (SPN) är ett Portmaster-tillägg som skyddar din identitet\noch din internettrafik från nyfikna blickar. Det sprider dina anslutningar över flera servrar,\nså att du kan nå internet från många platser samtidigt för att effektivt dölja\ndina spår.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Läs mer"
    },
    "process-tags": {
      "title": "Processtaggar",
      "content": "Taggar innehåller speciell metadata för processer och samlas in av Portmaster. Du kan använda dessa taggar i fingeravtryck för att bättre matcha processer, vilket annars skulle vara mycket svårare eller omöjligt att matcha korrekt."
    }
  },
  "tr": {
    "myKey": {
      "title": "Örnek İpucu",
      "content": "Bu, Markdown biçiminde hazırlanmış bir içeriktir.\n\nBu, çok seveceğiniz yepyeni ve bir o kadar da harika bir özellik!\nŞu Markdown özelliklerini bile destekler:\n- sıralı listeler\n- birden fazla öğe ile\n\nVe :rocket: emojiler\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Göster!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Merhaba!",
      "content": "Portmaster'ı yüklediğiniz için teşekkürler.\n"
    },
    "intro": {
      "title": "Portmaster İpuçları",
      "content": "Portmaster'ın nasıl çalıştığını öğrenmek için ipuçlarını açın.\n\nBunun gibi ipuçları Portmaster'ın her yerinde karşınıza çıkar. Bazı ipuçlarıyla bir öğe veya özellik için tura çıkabilirsiniz, tıpkı şöyle:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Durum Kalkanı ve Panel",
      "content": "Kalkan, Portmaster'ın durumuna dair üst düzey bir genel bakış sunar. Yeşil dışında bir renk alırsa, ne olup bittiğini anlatan bir bildirim arayın.\n\n__Paneli açmak için kalkana tıklayın.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Ağ Monitörü",
      "content": "Cihazınızda olup biten her şeyi gözlemleyin ve inceleyin.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Turu başlat",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Uygulama Bazlı Ayarlar",
      "content": "Genel varsayılanı geçersiz kılan uygulama bazlı ayarları yapılandırın.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Turu başlat",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "SPN Haritası",
      "content": "SPN haritasını görüntüleyin ve bağlantılarınızın nasıl yönlendirildiğini görün.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Genel Ayarlar",
      "content": "Portmaster'ın genel ayarlarını yapılandırın.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Turu başlat",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Yardım Alın",
      "content": "Hata bildirin, destek ekibiyle iletişime geçin veya ayrıntılı Portmaster belgelerine göz atın.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Sayfayı Aç",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Sürüm ve Araçlar",
      "content": "Portmaster'ın sürümünü görüntüleyin, özel eylemleri ve araçları kullanın.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Duraklat ve Devam Et",
      "content": "Portmaster'ın korumasını ve ağ izlemesini geçici olarak devre dışı bırakın.\n\nYalnızca SPN'yi duraklatmayı ya da tüm korumayı tamamen kapatmayı seçin.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Kapat ve Yeniden Başlat",
      "content": "Portmaster'ı kapatın veya yeniden başlatın.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Arayüz Modu",
      "content": "Gösterilen ayar ve bilgi miktarını hızlıca değiştirin.\n\nGizlenen ayarlar yürürlükte kalmaya devam eder. Kullanıcı arayüzünü kapattığınızda mod varsayılana döner.\n",
      "buttons": [
        {
          "name": "Varsayılan Arayüz Modunu Değiştir",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Portmaster Durumu",
      "content": "Bu kalkan size Portmaster'ın güncel durumunu gösterir:\n\n- 🟢 her şey yolunda\n- 🟡 bir şeyler ters gidiyor, ilgi gerekiyor\n- 🔴 tehlikeli durum, hemen müdahale edin\n\nBu renk kodu sistem tepsisindeki simgenin bir parçası olarak da gösterilir.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Ağ Derecelendirmesi",
      "content": "Yeni ağlara bağlanırken bile gizliliğinizi kendi elinizde tutun.\n\nPortmaster'da ayarları bir ortamda geçerli, diğerinde geçersiz olacak şekilde yapılandırırsınız; örneğin evde hassas bağlantılara izin verip halk kütüphanesinde vermemek gibi.\n\nTek yapmanız gereken, farklı bir ağa her bağlandığınızda ağ derecelendirmesini değiştirmek.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Ağ Derecelendirmesi: Güvenilir",
      "content": "Mevcut ağın güvenli olduğuna ve sizi koruduğuna güveniyorsunuz.\n\nÖrnekler:\n - ev ağınız\n - güvendiğiniz bir arkadaşınızın ağı\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Ağ Derecelendirmesi: Güvenilmez",
      "content": "Mevcut ağa güvenmiyorsunuz ve sizi güvende ve gizli tutup tutmayacağından kuşkuluyorsunuz.\n\nÖrnekler:\n - bir kafenin, kütüphanenin, trenin veya otelin halka açık WiFi ağı, ...\n - teknolojiye pek hâkim olmayan bir akrabanızın ağı\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Ağ Derecelendirmesi: Tehlike",
      "content": "Mevcut ağın ele geçirildiğini veya size karşı düşmanca davrandığını düşünüyorsunuz.\n\nÖrnekler:\n - ev ağınızda şüpheli bir şeyler oluyor\n\n<small>_Not: \"Tehlike\" derecelendirmesinde Portmaster fazlasıyla korumacı olur. Bu durum uygulamaların işlevlerini bozabilir veya onları kullanılamaz hale getirebilir._</small>\n"
    },
    "broadcast-info": {
      "title": "Yayın Bildirimleri",
      "content": "Yayın bildirimleri, Portmaster'ın güncellemeleri denetlerken indirdiği herkese açık mesajlardır.\n\nArdından Portmaster hangi mesajların gösterileceğine kendi cihazınızda karar verir.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Daha Fazla Bilgi"
    },
    "dashboardIntro": {
      "title": "Panel",
      "content": "Panel, Portmaster'ın etkin özelliklerine ve cihazınızda neler olup bittiğine dair ilk genel bakışı sunar.\n\nAksi belirtilmedikçe gösterilen tüm grafikler ve istatistikler, Portmaster'ın son 10 dakikada gördüklerine dayanır ve her 10 saniyede bir yenilenir.\n"
    },
    "networkMonitor": {
      "title": "Ağ Etkinliği",
      "content": "Cihazınızda olup biten her şeyi gözlemleyin.\n\nSon 10 dakikada etkin olan tüm uygulamaların ve süreçlerin bütün ağ bağlantılarına bakın. Daha ayrıntılı incelemek için herhangi bir uygulamaya veya sürece tıklayın.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Ağ Etkinliği",
      "content": "Bağlantıları gerçekleştikleri anda izleyin. Ayrıntıları görmek ve işlem yapmak için herhangi bir bağlantıya tıklayın.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Durum Özeti</b>\n<br /><br />\nGruplanmış bağlantılarda, toplam bağlantı sayısını gösteren renkli bir çubuk bulunur;\nayrıca izin verilen (yeşil) ile engellenen/başarısız (gri) bağlantılar arasındaki yüzdeyi de gösterir.\n<br /><br />\nTek bir bağlantının üç durumu vardır:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>İzin Verildi</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Engellendi</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Başarısız</b> <br />\n\nDaire doluysa, bağlantıya _mevcut_ ayarlarınız izin vermiş veya engellemiştir.<br />\nDaire boşsa, bağlantıya _önceki_ ayarlar izin vermiş veya engellemiştir.\nMevcut ayarlarınız farklı karar verebilir.\n"
    },
    "globalSettings": {
      "title": "Genel Ayarlar",
      "content": "Burada sistem genelinde tercihler belirleyebilir ve tüm uygulamalarınız ile bağlantılarınız için varsayılan kurallar yapılandırabilirsiniz.\n\nDaha katı bir genel kural kümesi oluşturup ardından uygulama ayarlarında genel varsayılanı geçersiz kılan istisnalar tanımlamak kolaydır.\n"
    },
    "appsTitle": {
      "title": "Uygulamalara Genel Bakış",
      "content": "Portmaster'ın ağda etkin olduğunu gördüğü tüm uygulamalar veya süreçler burada listelenir ve burada yapılandırılabilir.\n\nUygulamalar sınıflandırılır ve yalnızca bir kez görünür:\n\n- **Etkin:** hâlihazırda etkin olan ve Ağ Monitörü'nde görünen uygulamalar\n- **Son Kullanılanlar:** son bir hafta içinde bir süre etkin olmuş uygulamalar\n- **Son Düzenlenenler:** ayarları son bir hafta içinde düzenlenmiş uygulamalar\n- **Diğer:** diğer tüm uygulamalar\n"
    },
    "appSettings": {
      "title": "Uygulama Ayarları",
      "content": "Burada genel ayarları geçersiz kılan uygulamaya özel ayarları yapılandırabilirsiniz.\n\nDaha katı bir genel kural kümesi oluşturup ardından uygulama ayarlarında genel varsayılanı geçersiz kılan istisnalar tanımlamak kolaydır.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Görüntüleme Modu",
      "content": "Hangi ayarların gösterileceğini hızlıca değiştirin:\n\n**Etkin Olanları Göster:**<br>\nYalnızca genel varsayılanı geçersiz kılan uygulamaya özel ayarları göster.\n\n**Tümünü Göster:**<br>\nTüm ayarları göster. Genel varsayılanı geçersiz kılan uygulamaya özel ayarlar vurgulanır.\n"
    },
    "appSettings-QuickSettings": {
      "title": "En Önemli Ayarları Hızlıca Değiştirin",
      "content": "__Bağlantıları Engelleyin__\n\nBaşka hiçbir şey giden bir bağlantıya izin vermediğinde veya onu engellemediğinde geçerli olacak varsayılan eylemi belirleyin.\n\nDiğer ayarlar bunun üzerine yazabildiğinde, anahtarın yanındaki sarı nokta olası istisnalar konusunda sizi bilgilendirir.\n\n__SPN__\n\nBu uygulama için SPN'yi hızlıca açıp kapatın.\n\nDiğer ayarlar bunun üzerine yazabildiğinde, anahtarın yanındaki sarı nokta olası istisnalar konusunda sizi bilgilendirir.\n\n__Geçmişi Sakla__\n\nDaha sonra görüntülemek ve aramak için bağlantıları bir veritabanına (disk üzerine) kaydedin.\n\nDeğişikliklerin tüm bağlantılara uygulanması birkaç dakika sürebilir.\n"
    },
    "support-page-related-issues": {
      "title": "Yerel Sorun Araması",
      "content": "Herkese açık sorunlar yalnızca cihazınızda aranır; siz istemedikçe hiçbir veri cihazınızdan çıkmaz.\n\nHerkese açık GitHub sorunları, GitHub ile doğrudan teması önlemek için destek sistemimiz aracılığıyla indirilir.\n"
    },
    "spn": {
      "title": "Safing Gizlilik Ağı",
      "content": "Safing Gizlilik Ağı (SPN), kimliğinizi ve\nİnternet trafiğinizi meraklı gözlerden koruyan bir Portmaster eklentisidir. Bağlantılarınızı birden çok sunucuya dağıtır,\nizlerinizi etkili biçimde gizlemek için İnternet'e aynı anda birçok yerden\nerişmenizi sağlar.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Daha Fazla Bilgi"
    },
    "process-tags": {
      "title": "Süreç Etiketleri",
      "content": "Etiketler, süreçlere ait özel üst verilerdir ve Portmaster tarafından toplanır. Bu etiketleri parmak izlerinde kullanarak, aksi hâlde doğru eşleştirilmesi çok daha zor hatta imkânsız olan süreçleri daha iyi eşleştirebilirsiniz."
    }
  },
  "uk": {
    "myKey": {
      "title": "Приклад підказки",
      "content": "Це вміст, відформатований у Markdown.\n\nЦе дуже класна нова функція, яка вам неодмінно сподобається!\nВона навіть підтримує такі можливості Markdown:\n- упорядковані списки\n- з кількома елементами\n\nІ :rocket: емодзі\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Покажіть!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Привіт!",
      "content": "Дякуємо за встановлення Portmaster.\n"
    },
    "intro": {
      "title": "Підказки Portmaster",
      "content": "Відкрийте підказки, щоб дізнатися, як працює Portmaster.\n\nТакі підказки трапляються по всьому Portmaster. Деякі з них дають змогу пройти екскурсію елементом або функцією, ось так:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Щит стану та панель керування",
      "content": "Щит дає загальний огляд стану Portmaster. Якщо він набуде будь-якого кольору, крім зеленого, пошукайте сповіщення, яке розповість, що відбувається.\n\n__Натисніть на щит, щоб відкрити панель керування.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Монітор мережі",
      "content": "Спостерігайте й досліджуйте все, що відбувається на вашому пристрої.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Пройти екскурсію",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Налаштування програм",
      "content": "Налаштуйте параметри для кожної програми, які перевизначають глобальні типові значення.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Пройти екскурсію",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "Карта SPN",
      "content": "Переглядайте карту SPN і бачте, як маршрутизуються ваші з'єднання.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Глобальні налаштування",
      "content": "Налаштуйте глобальні параметри Portmaster.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Пройти екскурсію",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Отримати допомогу",
      "content": "Повідомте про помилку, зверніться до підтримки або перегляньте розширену документацію Portmaster.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Відкрити сторінку",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Версія та інструменти",
      "content": "Перегляньте версію Portmaster і скористайтеся спеціальними діями та інструментами.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Пауза та відновлення",
      "content": "Тимчасово вимкніть захист і моніторинг мережі Portmaster.\n\nВиберіть призупинення лише SPN або повне вимкнення всього захисту.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Вимкнення та перезапуск",
      "content": "Вимкніть або перезапустіть Portmaster.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Режим інтерфейсу",
      "content": "Швидко змінюйте обсяг налаштувань та інформації, що показуються.\n\nПриховані налаштування все ще діють. Після закриття інтерфейсу користувача режим повертається до типового.\n",
      "buttons": [
        {
          "name": "Змінити типовий режим інтерфейсу",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Стан Portmaster",
      "content": "Цей щит показує поточний стан Portmaster:\n\n- 🟢 усе гаразд\n- 🟡 щось не так, потрібна увага\n- 🔴 небезпечний стан, реагуйте негайно\n\nЦей колірний код також показується на значку в системному лотку.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Оцінка мережі",
      "content": "Контролюйте приватність навіть під час підключення до нових мереж.\n\nУ Portmaster ви налаштовуєте параметри так, щоб вони діяли в одному середовищі, але не в іншому: наприклад, дозволяєте чутливі з'єднання вдома, але не в публічній бібліотеці.\n\nЄдине, що потрібно робити, — змінювати оцінку мережі щоразу, коли ви підключаєтеся до іншої мережі.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Оцінка мережі: довірена",
      "content": "Ви довіряєте поточній мережі, вважаєте її безпечною та такою, що вас захищає.\n\nПриклади:\n - ваша домашня мережа\n - мережа друга, якому ви довіряєте\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Оцінка мережі: недовірена",
      "content": "Ви не довіряєте поточній мережі й сумніваєтеся, чи вона збереже вашу безпеку та приватність.\n\nПриклади:\n - публічний WiFi у кав'ярні, бібліотеці, потязі, готелі, ...\n - мережа родича, який не розбирається в техніці\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Оцінка мережі: небезпека",
      "content": "Ви вважаєте, що поточну мережу зламано або вона налаштована вороже щодо вас.\n\nПриклади:\n - у вашій домашній мережі відбувається щось підозріле\n\n<small>_Примітка: в оцінці «небезпека» Portmaster стає дуже обережним. Це може порушити роботу програм або зробити їх непридатними._</small>\n"
    },
    "broadcast-info": {
      "title": "Широкомовні сповіщення",
      "content": "Широкомовні сповіщення — це публічні повідомлення, які Portmaster завантажує під час перевірки оновлень.\n\nДалі Portmaster локально вирішує, які повідомлення слід показати.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Дізнатися більше"
    },
    "dashboardIntro": {
      "title": "Панель керування",
      "content": "Панель керування дає перший огляд активних функцій Portmaster і того, що відбувається на вашому пристрої.\n\nЯкщо не зазначено інше, усі показані графіки та статистика базуються на тому, що Portmaster бачив за останні 10 хвилин, і оновлюються кожні 10 секунд.\n"
    },
    "networkMonitor": {
      "title": "Мережева активність",
      "content": "Спостерігайте за всім, що відбувається на вашому пристрої.\n\nПерегляньте всі мережеві з'єднання всіх програм і процесів, які були активні за останні 10 хвилин. Натисніть на будь-яку програму або процес, щоб дослідити докладніше.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Мережева активність",
      "content": "Стежте за з'єднаннями в міру їх виникнення. Натисніть на будь-яке з'єднання, щоб переглянути подробиці та вжити заходів.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Зведення станів</b>\n<br /><br />\nЗгруповані з'єднання мають кольорову смугу, яка показує загальну кількість з'єднань,\nа також відсоткове співвідношення між дозволеними (зелені) і заблокованими або невдалими (сірі) з'єднаннями.\n<br /><br />\nОкреме з'єднання має три стани:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Дозволено</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Заблоковано</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Невдача</b> <br />\n\nЯкщо кружечок заповнений, з'єднання дозволили або заблокували ваші _поточні_ налаштування.<br />\nЯкщо кружечок порожній, з'єднання дозволили або заблокували _попередні_ налаштування.\nВаші поточні налаштування могли б вирішити інакше.\n"
    },
    "globalSettings": {
      "title": "Глобальні налаштування",
      "content": "Тут ви можете задати загальносистемні параметри та налаштувати типові правила для всіх ваших програм і з'єднань.\n\nЛегко створити жорсткіший глобальний набір правил, а потім додати винятки в налаштуваннях програм, які перевизначають глобальні типові значення.\n"
    },
    "appsTitle": {
      "title": "Огляд програм",
      "content": "Усі програми або процеси, які Portmaster бачив активними в мережі, перелічено тут, і їх можна налаштувати.\n\nПрограми розподіляються за категоріями й з'являються лише один раз:\n\n- **Активні:** програми, які зараз активні та видимі в моніторі мережі\n- **Нещодавно використані:** програми, які були активні впродовж останнього тижня\n- **Нещодавно змінені:** програми, налаштування яких редагували впродовж останнього тижня\n- **Інші:** усі інші програми\n"
    },
    "appSettings": {
      "title": "Налаштування програми",
      "content": "Тут ви можете налаштувати параметри конкретної програми, які перевизначають глобальні налаштування.\n\nЛегко створити жорсткіший глобальний набір правил, а потім додати винятки в налаштуваннях програм, які перевизначають глобальні типові значення.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Режим відображення",
      "content": "Швидко змінюйте, які налаштування показуються:\n\n**Показати активні:**<br>\nПоказувати лише налаштування програми, які перевизначають глобальні типові значення.\n\n**Показати всі:**<br>\nПоказати всі налаштування. Налаштування програми, які перевизначають глобальні типові значення, виділяються.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Швидка зміна найважливіших налаштувань",
      "content": "__Блокувати з'єднання__\n\nЗадайте типову дію для випадку, коли ніщо інше не дозволяє і не блокує вихідне з'єднання.\n\nЯкщо інші налаштування можуть це перевизначити, жовта крапка біля перемикача повідомить вас про можливі винятки.\n\n__SPN__\n\nШвидко вмикайте або вимикайте SPN для цієї програми.\n\nЯкщо інші налаштування можуть це перевизначити, жовта крапка біля перемикача повідомить вас про можливі винятки.\n\n__Зберігати історію__\n\nЗберігайте з'єднання в базі даних (на диску), щоб згодом переглядати їх і шукати.\n\nЗміни можуть застосуватися до всіх з'єднань за кілька хвилин.\n"
    },
    "support-page-related-issues": {
      "title": "Локальний пошук проблем",
      "content": "Публічні проблеми шукаються лише локально, тож жодні дані не залишають ваш пристрій, доки ви не вирішите інакше.\n\nПублічні проблеми з GitHub завантажуються через нашу систему підтримки, щоб не звертатися до GitHub напряму.\n"
    },
    "spn": {
      "title": "Мережа приватності Safing",
      "content": "Мережа приватності Safing (SPN) — це додаток до Portmaster, який захищає вашу особу\nта інтернет-трафік від сторонніх очей. Він розподіляє ваші з'єднання між багатьма серверами,\nдозволяючи вам виходити в інтернет одночасно з багатьох місць, щоб ефективно приховати\nваші сліди.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Дізнатися більше"
    },
    "process-tags": {
      "title": "Теги процесів",
      "content": "Теги містять особливі метадані процесів і збираються Portmaster. Ви можете використовувати ці теги у відбитках, щоб точніше зіставляти процеси, які інакше було б значно важче або й неможливо зіставити правильно."
    }
  },
  "vi": {
    "myKey": {
      "title": "Ví dụ Tipup",
      "content": "Đây là nội dung được định dạng bằng Markdown.\n\nĐây là một tính năng mới cực kỳ thú vị mà bạn sẽ rất thích!\nNó còn hỗ trợ các tính năng Markdown như:\n- danh sách có thứ tự\n- với nhiều mục\n\nVà emoji :rocket:\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "Cho tôi xem!",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "Xin chào!",
      "content": "Cảm ơn bạn đã cài đặt Portmaster.\n"
    },
    "intro": {
      "title": "Mẹo dùng Portmaster",
      "content": "Mở phần mẹo để tìm hiểu cách Portmaster hoạt động.\n\nNhững mẹo như thế này có ở khắp nơi trong Portmaster. Với một số mẹo, bạn có thể đi theo một chuyến tham quan về một phần tử hoặc tính năng, như thế này:\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "Khiên trạng thái & Bảng điều khiển",
      "content": "Khiên cho bạn cái nhìn tổng quan về trạng thái của Portmaster. Nếu khiên chuyển sang màu khác màu xanh lá, hãy tìm thông báo cho biết điều gì đang xảy ra.\n\n__Nhấp vào khiên để mở bảng điều khiển.__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "Giám sát mạng",
      "content": "Theo dõi và tìm hiểu mọi thứ đang diễn ra trên thiết bị của bạn.\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "Xem hướng dẫn",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "Cài đặt theo từng ứng dụng",
      "content": "Thiết lập cài đặt riêng cho từng ứng dụng, ghi đè lên giá trị mặc định chung.\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "Xem hướng dẫn",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "Bản đồ SPN",
      "content": "Xem bản đồ SPN để biết các kết nối của bạn được định tuyến như thế nào.\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "Cài đặt chung",
      "content": "Thiết lập cài đặt chung của Portmaster.\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "Xem hướng dẫn",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "Nhận trợ giúp",
      "content": "Báo lỗi, liên hệ bộ phận hỗ trợ hoặc xem tài liệu đầy đủ về Portmaster.\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "Mở trang",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "Phiên bản và công cụ",
      "content": "Xem phiên bản của Portmaster và dùng các thao tác cùng công cụ đặc biệt.\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "Tạm dừng và tiếp tục",
      "content": "Tạm thời tắt tính năng bảo vệ và giám sát mạng của Portmaster.\n\nBạn có thể chọn chỉ tạm dừng SPN hoặc tắt hoàn toàn mọi tính năng bảo vệ.\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "Tắt và khởi động lại",
      "content": "Tắt hoặc khởi động lại Portmaster.\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "Chế độ giao diện",
      "content": "Thay đổi nhanh lượng cài đặt và thông tin được hiển thị.\n\nCác cài đặt bị ẩn vẫn có hiệu lực. Sau khi đóng giao diện người dùng, chế độ sẽ trở về mặc định.\n",
      "buttons": [
        {
          "name": "Đổi chế độ giao diện mặc định",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Trạng thái Portmaster",
      "content": "Khiên này cho bạn biết trạng thái hiện tại của Portmaster:\n\n- 🟢 mọi thứ đều ổn\n- 🟡 có điều gì đó không ổn, cần chú ý\n- 🔴 tình trạng nguy hiểm, cần xử lý ngay\n\nMã màu này cũng được hiển thị trên biểu tượng ở khay hệ thống.\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "Đánh giá mạng",
      "content": "Kiểm soát quyền riêng tư của bạn ngay cả khi kết nối với mạng mới.\n\nTrong Portmaster, bạn thiết lập để một cài đặt có hiệu lực ở môi trường này nhưng không có hiệu lực ở môi trường khác, chẳng hạn cho phép các kết nối nhạy cảm ở nhà nhưng không cho phép ở thư viện công cộng.\n\nBạn chỉ cần thay đổi đánh giá mạng mỗi khi kết nối với một mạng khác.\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "Đánh giá mạng: Tin cậy",
      "content": "Bạn tin rằng mạng hiện tại an toàn và bảo vệ bạn.\n\nVí dụ:\n - mạng tại nhà của bạn\n - mạng của một người bạn mà bạn tin tưởng\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "Đánh giá mạng: Không tin cậy",
      "content": "Bạn không tin mạng hiện tại và nghi ngờ liệu nó có giữ cho bạn an toàn và riêng tư hay không.\n\nVí dụ:\n - WiFi công cộng của quán cà phê, thư viện, tàu hỏa, khách sạn, ...\n - mạng của một người thân không rành công nghệ\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "Đánh giá mạng: Nguy hiểm",
      "content": "Bạn cho rằng mạng hiện tại đã bị xâm nhập hoặc đang chống lại bạn.\n\nVí dụ:\n - có điều gì đó đáng ngờ đang diễn ra trong mạng tại nhà của bạn\n\n<small>_Lưu ý: Ở mức đánh giá \"Nguy hiểm\", Portmaster sẽ bảo vệ rất nghiêm ngặt. Điều này có thể làm hỏng chức năng của ứng dụng hoặc khiến chúng không dùng được._</small>\n"
    },
    "broadcast-info": {
      "title": "Thông báo phát sóng",
      "content": "Thông báo phát sóng là những thông điệp công khai được Portmaster tải về khi kiểm tra bản cập nhật.\n\nSau đó Portmaster tự quyết định ngay trên máy những thông điệp nào sẽ được hiển thị.\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "Tìm hiểu thêm"
    },
    "dashboardIntro": {
      "title": "Bảng điều khiển",
      "content": "Bảng điều khiển cho bạn cái nhìn đầu tiên về các tính năng đang hoạt động của Portmaster và những gì đang diễn ra trên thiết bị của bạn.\n\nTrừ khi có ghi chú khác, mọi biểu đồ và số liệu hiển thị đều dựa trên những gì Portmaster ghi nhận trong 10 phút gần nhất và được làm mới 10 giây một lần.\n"
    },
    "networkMonitor": {
      "title": "Hoạt động mạng",
      "content": "Theo dõi mọi thứ đang diễn ra trên thiết bị của bạn.\n\nXem tất cả kết nối mạng của mọi ứng dụng và tiến trình đã hoạt động trong 10 phút gần nhất. Nhấp vào bất kỳ ứng dụng hoặc tiến trình nào để tìm hiểu sâu hơn.\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "Hoạt động mạng",
      "content": "Theo dõi các kết nối ngay khi chúng diễn ra. Nhấp vào bất kỳ kết nối nào để xem chi tiết và xử lý.\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>Tóm tắt trạng thái</b>\n<br /><br />\nCác kết nối được nhóm lại có một thanh màu cho biết tổng số kết nối,\ncùng tỷ lệ phần trăm giữa các kết nối được cho phép (màu xanh lá) và bị chặn/thất bại (màu xám).\n<br /><br />\nMỗi kết nối riêng lẻ có ba trạng thái:<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>Được phép</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>Bị chặn</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>Thất bại</b> <br />\n\nNếu vòng tròn đầy, cài đặt _hiện tại_ của bạn đã cho phép hoặc chặn kết nối đó.<br />\nNếu vòng tròn rỗng, cài đặt _trước đây_ đã cho phép hoặc chặn kết nối đó.\nCài đặt hiện tại của bạn có thể sẽ quyết định khác.\n"
    },
    "globalSettings": {
      "title": "Cài đặt chung",
      "content": "Tại đây bạn có thể đặt tùy chọn cho toàn hệ thống và thiết lập các quy tắc mặc định cho mọi ứng dụng cùng kết nối của mình.\n\nBạn có thể dễ dàng tạo một bộ quy tắc chung chặt chẽ hơn, rồi tạo các ngoại lệ trong cài đặt ứng dụng để ghi đè lên giá trị mặc định chung.\n"
    },
    "appsTitle": {
      "title": "Tổng quan ứng dụng",
      "content": "Mọi ứng dụng hoặc tiến trình mà Portmaster thấy hoạt động trên mạng đều được liệt kê và có thể thiết lập tại đây.\n\nỨng dụng được phân loại và chỉ xuất hiện một lần:\n\n- **Đang hoạt động:** ứng dụng hiện đang hoạt động và hiển thị trong Giám sát mạng\n- **Dùng gần đây:** ứng dụng đã hoạt động trong khoảng một tuần trở lại đây\n- **Sửa gần đây:** ứng dụng có cài đặt được sửa trong một tuần trở lại đây\n- **Khác:** mọi ứng dụng còn lại\n"
    },
    "appSettings": {
      "title": "Cài đặt ứng dụng",
      "content": "Tại đây bạn có thể thiết lập các cài đặt riêng cho ứng dụng, ghi đè lên cài đặt chung.\n\nBạn có thể dễ dàng tạo một bộ quy tắc chung chặt chẽ hơn, rồi tạo các ngoại lệ trong cài đặt ứng dụng để ghi đè lên giá trị mặc định chung.\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "Chế độ hiển thị",
      "content": "Thay đổi nhanh những cài đặt được hiển thị:\n\n**Xem mục đang hoạt động:**<br>\nChỉ hiển thị các cài đặt riêng của ứng dụng ghi đè lên giá trị mặc định chung.\n\n**Xem tất cả:**<br>\nHiển thị mọi cài đặt. Các cài đặt riêng của ứng dụng ghi đè lên giá trị mặc định chung sẽ được làm nổi bật.\n"
    },
    "appSettings-QuickSettings": {
      "title": "Thay đổi nhanh những cài đặt quan trọng nhất",
      "content": "__Chặn kết nối__\n\nĐặt thao tác mặc định cho trường hợp không có cài đặt nào khác cho phép hoặc chặn một kết nối đi ra.\n\nKhi các cài đặt khác có thể ghi đè lên cài đặt này, một chấm màu vàng bên cạnh nút gạt sẽ cho bạn biết về các ngoại lệ có thể có.\n\n__SPN__\n\nBật hoặc tắt nhanh SPN cho ứng dụng này.\n\nKhi các cài đặt khác có thể ghi đè lên cài đặt này, một chấm màu vàng bên cạnh nút gạt sẽ cho bạn biết về các ngoại lệ có thể có.\n\n__Lưu lịch sử__\n\nLưu các kết nối vào cơ sở dữ liệu (trên ổ đĩa) để sau này xem lại và tìm kiếm.\n\nCác thay đổi có thể mất vài phút mới áp dụng cho mọi kết nối.\n"
    },
    "support-page-related-issues": {
      "title": "Tìm kiếm sự cố cục bộ",
      "content": "Các sự cố công khai chỉ được tìm kiếm ngay trên máy, nên không có dữ liệu nào rời khỏi thiết bị của bạn cho đến khi bạn quyết định.\n\nCác sự cố công khai trên GitHub được tải về qua hệ thống hỗ trợ của chúng tôi để tránh việc phải truy cập trực tiếp GitHub.\n"
    },
    "spn": {
      "title": "Mạng riêng tư Safing",
      "content": "Mạng riêng tư Safing (SPN) là một tiện ích bổ sung của Portmaster giúp bảo vệ danh tính\nvà lưu lượng Internet của bạn khỏi những con mắt tò mò. Nó phân tán các kết nối của bạn qua nhiều máy chủ,\ncho phép bạn truy cập Internet từ nhiều nơi cùng lúc để che giấu\ndấu vết của mình một cách hiệu quả.\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "Tìm hiểu thêm"
    },
    "process-tags": {
      "title": "Thẻ tiến trình",
      "content": "Thẻ lưu giữ siêu dữ liệu đặc biệt của tiến trình và được Portmaster thu thập. Bạn có thể dùng các thẻ này trong dấu vân tay để khớp tiến trình chính xác hơn, việc mà nếu không sẽ khó hơn rất nhiều hoặc thậm chí không thể khớp đúng."
    }
  },
  "zh-CN": {
    "myKey": {
      "title": "提示浮层示例",
      "content": "这是使用 Markdown 格式编写的正文。\n\n这是一个你一定会喜欢的超酷新功能！\n它甚至支持下面这些 Markdown 特性：\n- 有序列表\n- 包含多个条目\n\n还有 :rocket: 这样的表情符号\n\n### :tada: :facepalm:\n",
      "url": "https://docs.safing.io/?source=Portmaster",
      "urlText": "让我看看！",
      "nextKey": "navMonitor"
    },
    "introTipup": {
      "title": "你好！",
      "content": "感谢安装 Portmaster。\n"
    },
    "intro": {
      "title": "Portmaster 提示",
      "content": "打开提示，了解 Portmaster 是怎么工作的。\n\n像这样的提示遍布 Portmaster 各处。有些提示还能带你逐个浏览某个界面元素或功能，就像这样：\n",
      "nextKey": "navShield"
    },
    "navShield": {
      "title": "状态盾牌与仪表盘",
      "content": "盾牌让你一眼掌握 Portmaster 的整体状态。一旦它变成绿色以外的颜色，请查看通知，了解当前发生了什么。\n\n__点击盾牌即可打开仪表盘。__\n",
      "nextKey": "navMonitor"
    },
    "navMonitor": {
      "title": "网络监视器",
      "content": "总览并调查设备上发生的一切。\n",
      "nextKey": "navApps",
      "buttons": [
        {
          "name": "开始导览",
          "action": {
            "Type": "open-page",
            "Payload": "monitor"
          },
          "nextKey": "networkMonitor"
        }
      ]
    },
    "navApps": {
      "title": "按应用的设置",
      "content": "配置按应用生效、可覆盖全局默认值的设置。\n",
      "nextKey": "navMap",
      "buttons": [
        {
          "name": "开始导览",
          "action": {
            "Type": "open-page",
            "Payload": "apps"
          },
          "nextKey": "appsTitle"
        }
      ]
    },
    "navMap": {
      "title": "SPN 地图",
      "content": "查看 SPN 地图，了解你的连接是如何被路由的。\n",
      "nextKey": "navSettings"
    },
    "navSettings": {
      "title": "全局设置",
      "content": "配置 Portmaster 的全局设置。\n",
      "nextKey": "navSupport",
      "buttons": [
        {
          "name": "开始导览",
          "action": {
            "Type": "open-page",
            "Payload": "settings"
          },
          "nextKey": "globalSettings"
        }
      ]
    },
    "navSupport": {
      "title": "获取帮助",
      "content": "报告错误、联系支持团队，或查看 Portmaster 的详细文档。\n",
      "nextKey": "navTools",
      "buttons": [
        {
          "name": "打开页面",
          "action": {
            "Type": "open-page",
            "Payload": "support"
          }
        }
      ]
    },
    "navTools": {
      "title": "版本与工具",
      "content": "查看 Portmaster 的版本，并使用特殊操作和工具。\n",
      "nextKey": "navPause"
    },
    "navPause": {
      "title": "暂停与恢复",
      "content": "临时停用 Portmaster 的防护和网络监视。\n\n你可以选择只暂停 SPN，或完全停用所有防护。\n",
      "nextKey": "navPower"
    },
    "navPower": {
      "title": "关闭与重启",
      "content": "关闭或重启 Portmaster。\n",
      "nextKey": "uiMode"
    },
    "uiMode": {
      "title": "界面模式",
      "content": "快速调整显示的设置数量和信息量。\n\n被隐藏的设置仍然生效。关闭用户界面后会恢复为默认值。\n",
      "buttons": [
        {
          "name": "更改默认界面模式",
          "action": {
            "Type": "open-setting",
            "Payload": {
              "Key": "core/expertiseLevel"
            }
          }
        }
      ]
    },
    "pilot-widget": {
      "title": "Portmaster 状态",
      "content": "这枚盾牌显示 Portmaster 的当前状态：\n\n- 🟢 一切正常\n- 🟡 有些不对劲，请检查\n- 🔴 危险状态，请立即处理\n\n这套颜色编码也会显示在系统托盘的图标中。\n"
    },
    "pilot-widget-NetworkRating": {
      "title": "网络评级",
      "content": "即使连接到新网络，也能掌控自己的隐私。\n\n在 Portmaster 中，你可以配置在某些环境下生效、而在另一些环境下不生效的设置，例如在家允许敏感连接，而在公共图书馆不允许。\n\n你只需在每次连接到不同网络时更改网络评级。\n",
      "nextKey": "pilot-widget-NetworkRating-Trusted"
    },
    "pilot-widget-NetworkRating-Trusted": {
      "title": "网络评级：可信",
      "content": "你信任当前网络安全可靠，并且会保护你。\n\n示例：\n - 你的家庭网络\n - 值得信赖的朋友的网络\n",
      "nextKey": "pilot-widget-NetworkRating-Untrusted"
    },
    "pilot-widget-NetworkRating-Untrusted": {
      "title": "网络评级：不可信",
      "content": "你不信任当前网络，怀疑它能否保障你的安全和隐私。\n\n示例：\n - 咖啡店、图书馆、火车、酒店等的公共 WiFi\n - 不太懂技术的亲戚家的网络\n",
      "nextKey": "pilot-widget-NetworkRating-Danger"
    },
    "pilot-widget-NetworkRating-Danger": {
      "title": "网络评级：危险",
      "content": "你认为当前网络已被入侵，或以其他方式对你不利。\n\n示例：\n - 你的家庭网络中出现了可疑活动\n\n<small>_注意：在“危险”评级下，Portmaster 会变得非常保守。这可能会破坏应用的功能，或使其无法使用。_</small>\n"
    },
    "broadcast-info": {
      "title": "广播通知",
      "content": "广播通知是 Portmaster 在检查更新时下载的公开消息。\n\n之后由 Portmaster 在本地决定显示哪些消息。\n",
      "url": "https://github.com/safing/portmaster/issues/703",
      "urlText": "了解更多"
    },
    "dashboardIntro": {
      "title": "仪表盘",
      "content": "仪表盘让你先大致了解 Portmaster 的已启用功能，以及设备上正在发生的事情。\n\n除非另有说明，所示的所有图表和统计均基于 Portmaster 在过去 10 分钟内观察到的情况，并且每 10 秒刷新一次。\n"
    },
    "networkMonitor": {
      "title": "网络活动",
      "content": "总览设备上发生的一切。\n\n查看过去 10 分钟内所有曾处于活动状态的应用和进程的全部网络连接。点击任意应用或进程可进一步调查。\n"
    },
    "networkMonitor-App-Focus-connection-history": {
      "title": "网络活动",
      "content": "实时监视正在发生的连接。点击任意连接可查看详情并采取操作。\n<br /><br />\n<span class=\"inline-block\">\n  <span class=\"pill-container\">\n    <span class=\"counter\">2k+</span>\n    <span class=\"pill\">\n      <span class=\"percentage\"></span>\n    </span>\n  </span>\n</span> <b>状态摘要</b>\n<br /><br />\n分组显示的连接会有一条彩色条，显示连接总数，\n以及允许（绿色）与被阻止或失败（灰色）连接之间的百分比。\n<br /><br />\n单个连接有三种状态：<br />\n<span class=\"verdict accept\"></span><span class=\"verdict accept outdated\"></span> <b>允许</b> <br />\n<span class=\"block verdict\"></span><span class=\"block verdict outdated\"></span> <b>阻止</b> <br />\n<span class=\"verdict failed\"></span><span class=\"verdict failed outdated\"></span> <b>失败</b> <br />\n\n如果圆圈是实心的，说明是你的_当前_设置允许或阻止了该连接。<br />\n如果圆圈是空心的，说明是_先前_的设置允许或阻止了该连接。\n你当前的设置可能会作出不同的判断。\n"
    },
    "globalSettings": {
      "title": "全局设置",
      "content": "在这里你可以设置系统级偏好，并为所有应用和连接配置默认规则。\n\n你可以轻松建立一套更严格的全局规则，然后在应用设置中创建例外，覆盖全局默认值。\n"
    },
    "appsTitle": {
      "title": "应用概览",
      "content": "Portmaster 在网络中看到的、曾处于活动状态的所有应用或进程都会列在这里，并可在此配置。\n\n应用经过分类，并且只会出现一次：\n\n- **活动：** 当前处于活动状态并在网络监视器中可见的应用\n- **最近使用：** 在过去一周内曾活动过的应用\n- **最近编辑：** 在过去一周内设置被编辑过的应用\n- **其他：** 所有其他应用\n"
    },
    "appSettings": {
      "title": "应用设置",
      "content": "在这里你可以配置应用专属的设置，它们会覆盖全局设置。\n\n你可以轻松建立一套更严格的全局规则，然后在应用设置中创建例外，覆盖全局默认值。\n",
      "nextKey": "appSettings-Filter"
    },
    "appSettings-Filter": {
      "title": "显示模式",
      "content": "快速切换显示哪些设置：\n\n**查看活动项：**<br>\n只显示覆盖全局默认值的应用专属设置。\n\n**查看全部：**<br>\n显示所有设置。覆盖全局默认值的应用专属设置会被高亮显示。\n"
    },
    "appSettings-QuickSettings": {
      "title": "快速更改最重要的设置",
      "content": "__阻止连接__\n\n设置当没有其他设置允许或阻止出站连接时的默认操作。\n\n当其他设置可能覆盖此项时，开关旁的黄点会提示你存在可能的例外。\n\n__SPN__\n\n快速为此应用启用或停用 SPN。\n\n当其他设置可能覆盖此项时，开关旁的黄点会提示你存在可能的例外。\n\n__保留历史记录__\n\n将连接保存到数据库（磁盘上），以便日后查看和搜索。\n\n更改可能需要几分钟才能应用到所有连接。\n"
    },
    "support-page-related-issues": {
      "title": "本地问题搜索",
      "content": "公开问题只在本地搜索，因此在你作出决定之前，任何数据都不会离开你的设备。\n\n公开的 GitHub 问题通过我们的支持系统下载，以避免直接暴露于 GitHub。\n"
    },
    "spn": {
      "title": "Safing 隐私网络",
      "content": "Safing 隐私网络（SPN）是 Portmaster 的附加组件，保护你的身份\n和互联网流量免受窥探。它把你的连接分散到多台服务器上，\n让你能同时从多个位置访问互联网，\n从而有效地隐藏行踪。\n",
      "url": "https://safing.io/spn/?source=Portmaster",
      "urlText": "了解更多"
    },
    "process-tags": {
      "title": "进程标签",
      "content": "标签保存进程的特殊元数据，由 Portmaster 收集。你可以在指纹中使用这些标签，以便更准确地匹配进程；否则要正确匹配会困难得多，甚至不可能。"
    }
  }
};

export function getHelpTextsFor(lang: string): HelpTextsMap {
  return HELPTEXTS[lang] || HELPTEXTS['en'];
}
