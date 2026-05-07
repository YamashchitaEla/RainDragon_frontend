import ePub from "epubjs";
import { useParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import '../styles/components/_book-chapter.css';
import '@fortawesome/fontawesome-free/css/all.min.css';

function Reader() {
    // Дані находяться в URL
    const { id } = useParams();
    const [book, setBook] = useState(null);
    const [spine, setSpine] = useState([]);
    const [index, setIndex] = useState(0);
    const [html, setHtml] = useState("");
    const epubRef = useRef(null);

    // Коли перший запит отримує 401 помилку, він дивиться на цей прапорець.
    // Якщо він false, значить ніхто ще не пішов за "кавою" (новим токеном). Ми ставимо його в true і починаємо процес оновлення.
    // Якщо він true, ми розуміємо: "О, хтось уже оновлює токен, мені просто треба зачекати".
    let isRefreshing = false;
    let refreshSubscribers = [];

    // Черга колбеків, які потрібно викликати після оновлення токена. Коли процес оновлення завершиться, ми викликаємо всі ці колбеки, передаючи їм новий токен.
    const subscribeTokenRefresh = (cb) => {
        refreshSubscribers.push(cb);
    };

    // Ця функція викликається після успішного оновлення токена. Вона проходить по всіх підписниках і викликає їх, передаючи новий токен.
    // Запити які чекають
    const onRefreshed = (token) => {
        refreshSubscribers.map((cb) => cb(token));
        refreshSubscribers = [];
    };

    const requestWithRefresh = async (url, options = {}) => {
        // Функція для виконання запиту з автоматичним оновленням токена при 401 помилці
        const makeRequest = (token) =>
            fetch(url, {
                ...options,
                headers: {
                    ...(options.headers || {}),
                    Authorization: `Bearer ${token || localStorage.getItem("token")}`,
                },
            });

        // Виконуємо запит вперше з поточним токеном
        let res = await makeRequest();

        if (res.status === 401) {
            if (!isRefreshing) {
                isRefreshing = true;
                try {
                    const refreshRes = await fetch("http://localhost:5000/api/refresh", {
                        method: "POST",
                        credentials: "include",
                    });

                    if (refreshRes.ok) {
                        const data = await refreshRes.json();
                        localStorage.setItem("token", data.accessToken);
                        isRefreshing = false;
                        // У кожний елемент масиву пробрасую новий токен, щоб вони могли повторити свої запити з оновленим токеном по черзі
                        onRefreshed(data.accessToken);
                    } else {
                        throw new Error("Refresh failed");
                    }
                } catch (err) {
                    isRefreshing = false;
                    localStorage.removeItem("token");
                    window.location.href = "/";
                    return res;
                }
            }

            // Створюємо проміс, який буде чекати, поки токен оновиться, і потім повторить оригінальний запит з новим токеном
            const retryOriginalRequest = new Promise((resolve) => {
                // resolve як курєр, що чекає. Залишаємо йому функцію sudscribeTokenRefresh, яка буде викликана, коли токен оновиться. Вона отримає новий токен і виконає makeRequest з цим токеном, а потім resolve цей проміс з результатом запиту.
                subscribeTokenRefresh((token) => {
                    resolve(makeRequest(token));
                });
            });
            return retryOriginalRequest;
        }

        return res;
    };

    // Збереження значення між ререндерами
    const startIndexRef = useRef(0);

    const findFirstH1Index = async (epub) => {
        for (let i = 0; i < epub.spine.items.length; i++) {
            const item = epub.spine.items[i];

            const section = await epub.load(item.href);

            let doc;

            if (section instanceof Document) {
                doc = section;
            } else {
                let html;

                if (typeof section === "string") {
                    html = section;
                } else {
                    html = new TextDecoder().decode(section);
                }
                const parser = new DOMParser();
                doc = parser.parseFromString(html, "text/html");
            }

            if (doc.querySelector("h1")) {
                return i;
            }
        }

        return 0;
    };

    useEffect(() => {
        const init = async () => {
            const response = await requestWithRefresh(`http://localhost:5000/api/text/${id}`);
            const blob = await response.blob();
            const epub = ePub(blob);

            epubRef.current = epub;

            await epub.ready;

            // Зміст фільтрований
            const filteredSpine = [];

            for (let item of epub.spine.items) {
                const section = await epub.load(item.href);

                let html;

                if (typeof section === "string") {
                    html = section;
                } else if (section instanceof Document) {
                    html = new XMLSerializer().serializeToString(section);
                } else {
                    html = new TextDecoder().decode(section);
                }

                const doc = new DOMParser().parseFromString(html, "text/html");
                const type = classifyChapter(doc);

                // Пропускаємо ілюстрації
                if (type !== "illustration") {
                    filteredSpine.push(item);
                }
            }

            // Він створює набір (Set) усіх дозволених href
            const allowedHrefs = new Set(
                filteredSpine.map(item => item.href)
            );

            // spine = список всіх файлів книги в правильному порядку
            setSpine(filteredSpine);

            const filteredToc = (epub.navigation?.toc || []).filter(item =>
                allowedHrefs.has(item.href)
            );

            setToc(filteredToc);

            // 1. Знаходимо стандартний початок (перший H1)
            const startIndex = await findFirstH1Index(epub);
            startIndexRef.current = startIndex;

            // 2. Перевіряємо, чи є збережена позиція в localStorage
            let indexToLoad = startIndex; // за замовчуванням ставимо початок

            const savedLocation = localStorage.getItem(`last_location_${id}`);
            if (savedLocation) {
                const parsed = JSON.parse(savedLocation);
                // Перевіряємо, чи індекс все ще валідний для цієї книги
                if (parsed.index >= 0 && parsed.index < filteredSpine.length) {
                    indexToLoad = parsed.index;
                    console.log("Відновлено позицію: розділ", indexToLoad);
                }
            }

            setIndex(indexToLoad);

            loadChapter(epub, filteredSpine[indexToLoad].href);
        };

        init();
    }, [book]); // Після book

    function classifyChapter(doc) {
        if (!doc || !doc.body) return "mixed";

        const imgCount = doc.querySelectorAll?.("img")?.length ?? 0;
        const textLength = doc.textContent?.length ?? 0;

        if (imgCount > 10 && textLength < 500) return "illustration";
        if (doc.querySelector?.("h1")) return "text";

        return "mixed";
    }

    const loadChapter = async (epub, href) => {
        const section = await epub.load(href);

        let html;

        if (typeof section === "string") {
            html = section;
        } else if (section instanceof Document) {
            // DOM → string HTML
            html = new XMLSerializer().serializeToString(section);
        } else {
            // binary → string
            html = new TextDecoder().decode(section);
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(html, "text/html");

        const type = classifyChapter(doc);
        if (type === "illustration") {
            // пропускаємо цей розділ
            return;
        }

        doc.querySelectorAll("img").forEach(img => img.remove());
        doc.querySelectorAll("strong").forEach(strong => strong.remove());
        doc.querySelectorAll("p").forEach(p => {
            if (p.innerHTML.trim() === "&nbsp;" || p.textContent.trim() === "") {
                p.remove();
            }
        });
        doc.querySelectorAll("p span").forEach(span => {
            span.replaceWith(...span.childNodes);
        });
        doc.querySelectorAll("p").forEach(p => {
            if (p.querySelector("a")) {
                p.remove();
            }
        });
        doc.querySelectorAll("*").forEach(el => {
            el.removeAttribute("style");
        });

        // Індексація абзаців
        doc.querySelectorAll("p").forEach((p, i) => {
            p.id = `para-${i}`; // Кожен абзац тепер має унікальний ID
            p.classList.add("selectable-para");
        });
        setHtml(doc.body.innerHTML);
    };

    const next = () => {
        const newIndex = index + 1;
        if (newIndex >= spine.length) return;

        setIndex(newIndex);
        loadChapter(epubRef.current, spine[newIndex].href);
    };

    const prev = () => {
        const newIndex = index - 1;
        if (newIndex < startIndexRef.current) return;

        setIndex(newIndex);
        loadChapter(epubRef.current, spine[newIndex].href);
    };

    // ТЕМА
    const [theme, setTheme] = useState("dragon");
    const toggleTheme = () => {
        setTheme(prev => {
            if (prev === "dragon") return "light";
            if (prev === "light") return "dark";
            return "dragon";
        });
    };

    // ШРИФТИ
    const [fontFamily, setFontFamily] = useState("Memory");
    const toggleFont = () => {
        setFontFamily(prev => {
            if (prev === "Memory") return "Times New Roman";
            if (prev === "Times New Roman") return "Arial";
            return "Memory";
        });
    };
    const [fontSize, setFontSize] = useState(18);
    // Мінімум 12 та максимум 30
    // Обираємо мінімальне або максимальне, щоб не опуститися за межі

    // Встановити розмір як css змінну
    useEffect(() => {
        document.documentElement.style.setProperty(
            "--font-size",
            `${fontSize}px`
        );
    }, [fontSize]);

    const [showToc, setShowToc] = useState(false);
    const [toc, setToc] = useState([]);

    const textRef = useRef(null);
    useEffect(() => {
        // textRef замість id
        // scrollIntoView перемістить сторінку так, щоб початок textRef був зверху
        if (textRef.current) {
            textRef.current.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
        // Кожного разу при зміні html
    }, [html]);

    // Автозакладка останньої сторінки 
    useEffect(() => {
        if (spine[index]) {
            localStorage.setItem(`last_location_${id}`, JSON.stringify({
                index: index,
                href: spine[index].href
            }));
        }
    }, [index, id]);

    // ЗАКЛАДКИ
    const [bookmarks, setBookmarks] = useState(() => {
        return JSON.parse(localStorage.getItem(`bookmarks_${id}`) || "[]");
    });
    // Для відображення кнопки біля абзацу
    const [selectedPara, setSelectedPara] = useState(null);

    // Перемикач закладки
    const toggleBookmark = (paraId) => {

        // Знаходимо назву поточного розділу за допомогою нашої функції
        const currentHref = spine[index].href;
        const chapterTitle = getChapterLabel(currentHref);

        const bookmarkData = {
            chapterIndex: index, //поточна глава
            chapterTitle: chapterTitle, //назва розділу
            paraId: paraId,
            text: document.getElementById(paraId)?.textContent?.substring(0, 50) + "..."
        };

        // Якщо вже існує
        const isExist = bookmarks.find(b => b.paraId === paraId && b.chapterIndex === index);

        let newBookmarks;
        if (isExist) {
            // Видаляє її (через фільтр залишаємося всі крім неї)
            newBookmarks = bookmarks.filter(b => !(b.paraId === paraId && b.chapterIndex === index));
        } else {
            newBookmarks = [...bookmarks, bookmarkData];
        }

        setBookmarks(newBookmarks);
        localStorage.setItem(`bookmarks_${id}`, JSON.stringify(newBookmarks));
        setSelectedPara(null); // Сховати кнопку після натискання
    };

    // Коли клікаємо на текст
    const handleWrapperClick = (e) => {
        // Шукає найближчий батьківський елемент тексту (абзац)
        const para = e.target.closest('.selectable-para');
        if (para) {
            // Отримаємо параметри 
            const rect = para.getBoundingClientRect();
            // Параметри кнопки збережено у стані
            setSelectedPara({
                id: para.id,
                top: para.offsetTop, // Позиція відносно контейнера
                left: rect.width - 40 // Кнопка з правого боку
            });
        } else {
            setSelectedPara(null);
        }
    };

    useEffect(() => {
        // Видаляємо всі старі виділення з екрану
        document.querySelectorAll('.is-bookmarked').forEach(el => el.classList.remove('is-bookmarked'));

        // Додаємо нові для поточного розділу
        bookmarks.forEach(b => {
            if (b.chapterIndex === index) {
                const el = document.getElementById(b.paraId);
                if (el) el.classList.add('is-bookmarked');
            }
        });
    }, [html, bookmarks, index]);

    // Генеруємо CSS-правило на основі масиву закладок
    const bookmarkStyles = bookmarks
        .filter(b => b.chapterIndex === index) // Тільки для поточного розділу
        .map(b => `#${b.paraId} { border-left: 3px solid #e74c3c; background-color: rgba(231, 76, 60, 0.1); padding-left: 10px; }`)
        .join("\n");

    const [showBookmarksPanel, setShowBookmarksPanel] = useState(false);
    const goToBookmark = async (bookmark) => {
        // Перевіряємо, чи ми вже в цьому розділі
        if (index !== bookmark.chapterIndex) {
            setIndex(bookmark.chapterIndex);
            await loadChapter(epubRef.current, spine[bookmark.chapterIndex].href);
        }

        // Дати React час відрендерити HTML (через невелику затримку)
        setTimeout(() => {
            // Перехід до абзацу
            const element = document.getElementById(bookmark.paraId);
            if (element) {
                element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                // Додамо тимчасовий ефект "мигтіння", щоб користувач побачив, куди перейшов
                element.style.transition = "background 0.5s";
                element.style.backgroundColor = "rgba(231, 76, 60, 0.3)";
                setTimeout(() => {
                    element.style.backgroundColor = "";
                }, 2000);
            }
        }, 100);

        setShowBookmarksPanel(false); // Закриваємо панель
    };

    const getChapterLabel = (href) => {
        // Шукаємо елемент у змісті, чий href міститься у посиланні на файл
        // (використовуємо split('#')[0], щоб ігнорувати внутрішні якорі)
        const tocItem = toc.find(item => item.href.split('#')[0] === href.split('#')[0]);
        return tocItem ? tocItem.label : "Невідомий розділ";
    };

    return (
        <div ref={textRef} className="book-chapter">
            <div className="book-chapter__chapter">
                {(showToc || showBookmarksPanel) && (
                    <div
                        className="book-chapter__overlay"
                        onClick={() => {
                            setShowToc(false);
                            setShowBookmarksPanel(false);
                        }}
                    />
                )}
                <style>{bookmarkStyles}</style>
                <div className="book-chapter__chapter-top">
                    <div className={`book-chapter__toc-panel ${showToc ? 'open' : ''}`}>
                        <div className="book-chapter__panel-header">
                            <h3>Зміст</h3>
                            <button className="close-sidebar-btn" onClick={() => setShowToc(false)}>
                                <i className="fa-solid fa-xmark"></i>
                            </button>
                        </div>
                        {toc.map((item, i) => (
                            <div className="book-chapter__chapter-top_item"
                                key={i}
                                onClick={() => {
                                    // 1. Шукаємо індекс розділу в нашому відфільтрованому spine
                                    // Використовуємо split('#')[0], щоб ігнорувати якір (anchor), якщо він є в href
                                    const newIndex = spine.findIndex(s =>
                                        s.href.split('#')[0] === item.href.split('#')[0]
                                    );
                                    if (newIndex !== -1) {
                                        setIndex(newIndex); // Оновлюємо глобальний індекс
                                        loadChapter(epubRef.current, item.href); // Завантажуємо текст
                                    } else {
                                        // Якщо раптом у змісті є посилання, яке ми відфільтрували (наприклад, картинка)
                                        loadChapter(epubRef.current, item.href);
                                    }
                                    setShowToc(false);
                                }}
                            >
                                {item.label}
                            </div>
                        ))}
                    </div>
                    <div className="book-chapter__chapter-text_parameters">
                        <button className="book-chapter__text-button" onClick={prev}>⬅</button>
                        <button className="book-chapter__text-button" onClick={toggleTheme}>
                            {theme === "light" && <i className="fa-solid fa-sun"></i>}
                            {theme === "dark" && <i className="fa-solid fa-moon"></i>}
                            {theme === "dragon" && <i className="fa-solid fa-dragon"></i>}
                        </button>
                        <button className="book-chapter__text-button" onClick={toggleFont}>
                            <i className="fa-solid fa-font"></i>
                            {fontFamily}
                        </button>
                        <button className="book-chapter__text-button" onClick={() => setFontSize(prev => Math.max(prev - 2, 12))}>
                            A-
                        </button>

                        <button className="book-chapter__text-button" onClick={() => setFontSize(prev => Math.min(prev + 2, 30))}>
                            A+
                        </button>
                        <button className="book-chapter__text-button" onClick={next}>➡</button>
                    </div>
                </div>
                <div className={`book-chapter__text
                        ${theme} ${fontFamily} ${fontSize}`}
                    style={{ position: 'relative' }}
                    onClick={handleWrapperClick}>
                    {selectedPara && (
                        <button
                            className="bookmark-btn"
                            style={{
                                position: 'absolute',
                                top: `${selectedPara.top}px`,
                                right: '10px',
                                zIndex: 10
                            }}
                            onClick={(e) => {
                                e.stopPropagation(); // Щоб не спрацював handleWrapperClick знову
                                toggleBookmark(selectedPara.id);
                            }}
                        >
                            <i className={
                                bookmarks.find(b => b.paraId === selectedPara.id && b.chapterIndex === index)
                                    ? "fa-solid fa-bookmark"
                                    : "fa-regular fa-bookmark"
                            }></i>
                        </button>
                    )}
                    <div dangerouslySetInnerHTML={{ __html: html }} />
                </div>
                <div className="book-chapter__chapter-text_table__bookmarks">
                    <button className="book-chapter__text-button" onClick={prev}>⬅</button>
                    <button className="book-chapter__text-button" onClick={() => setShowToc(show => !show)}>
                        <i className="fa-solid fa-list"></i>
                    </button>
                    {/* Кнопка для відкриття панелі закладок у меню */}

                    <button className="book-chapter__text-button" onClick={() => {
                        setShowBookmarksPanel(!showBookmarksPanel);
                        setShowToc(false); // Закриваємо зміст, якщо він відкритий
                    }}>
                        <i className="fa-solid fa-bookmark"></i>
                    </button>
                    <div className={`book-chapter__bookmarks-panel ${showBookmarksPanel ? 'open' : ''}`}>
                        <div className="book-chapter__bookmarks-panel__header">
                            <h3>Ваші закладки</h3>
                            <button className="close-panel-btn" onClick={() => setShowBookmarksPanel(false)}>
                                <i className="fa-solid fa-times"></i>
                            </button>
                        </div>
                        <div className="book-chapter__bookmarks-panel__list">
                            {bookmarks.length === 0 ? (
                                <p className="book-chapter__bookmarks-panel__header">У вас ще немає закладок</p>
                            ) : (
                                bookmarks.map((b, i) => (
                                    <div
                                        key={i}
                                        className="book-chapter__bookmarks-panel__item"
                                        onClick={() => goToBookmark(b)}
                                    >
                                        <span className="book-chapter__bookmarks-panel__item-text">"{b.text}"</span>
                                        <div className="book-chapter__bookmarks-panel__item-info">
                                            <span className="book-chapter__bookmarks-panel__item-chapter-name">
                                                {b.chapterTitle || `Розділ ${b.chapterIndex + 1}`}
                                            </span>
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    const updated = bookmarks.filter((_, idx) => idx !== i);
                                                    setBookmarks(updated);
                                                    localStorage.setItem(`bookmarks_${id}`, JSON.stringify(updated));
                                                }}
                                                className="book-chapter__bookmarks-panel__item-delete"
                                            >
                                                <i className="fa-solid fa-trash"></i>
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                    <button className="book-chapter__text-button" onClick={next}>➡</button>
                </div>
            </div>
        </div>
    );
}

export default Reader;