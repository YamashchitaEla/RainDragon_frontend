import React, { useEffect, useState } from "react"; // Виправив імпорт (прибрав 'use')
import { useParams, useLocation, useNavigate } from "react-router-dom";
import '../styles/components/_create-book.css';
import { jwtDecode } from "jwt-decode";

function CreateBookPage() {

    const [isAdmin, setIsAdmin] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    useEffect(() => {
        const token = localStorage.getItem("token");
        const currentUser = jwtDecode(token);
        const isAdmin = currentUser.admin === true;
        if (!isAdmin) {
            alert("У вас немає прав для доступу до цієї сторінки.");
            window.location.href = "/"; // Перенаправлення на головну сторінку
        }
    }, []);

    const { id } = useParams(); // Отримуємо ID з URL
    const location = useLocation();
    const navigate = useNavigate();

    // Перевіряємо режим: якщо є id, це швидше за все редагування
    const mode = location.state?.mode || (id ? "edit" : "create");

    const [book, setBook] = useState(null);

    // Список авторів та жанрів для вибору
    const [authorsList, setAuthorsList] = useState([]);
    const [genresList, setGenresList] = useState([]);

    // Обрані автори та жанри для книги
    const [selectedAuthors, setSelectedAuthors] = useState([]);
    const [selectedGenres, setSelectedGenres] = useState([]);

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

    // ЗАВАНТАЖЕННЯ ДАНИХ КНИГИ ПРИ РЕДАГУВАННІ
    useEffect(() => {
        if (mode === "edit" && id) {
            const fetchBookData = async () => {
                try {
                    const res = await requestWithRefresh(`http://localhost:5000/api/${id}`);
                    if (res.ok) {
                        const data = await res.json();
                        console.log("Дані книги для редагування:", data);
                        setBook(data.bookInfo || null);
                    }
                } catch (err) {
                    console.error("Помилка завантаження даних книги:", err);
                }
            };
            fetchBookData();
        }
    }, [id, mode]);

    // ЗАВАНТАЖЕННЯ ВИБРАНИХ АВТОРІВ ПРИ РЕДАГУВАННІ (якщо книга вже завантажена)
    useEffect(() => {
        if (mode === "edit" && book) {
            const fetchBookAuthors = async () => {
                try {
                    const res = await requestWithRefresh(`http://localhost:5000/api/writers/${book.id}`, {
                        method: "GET",
                        headers: {
                            "Authorization": `Bearer ${localStorage.getItem("token")}`
                        }
                    });
                    if (res.ok) {
                        const data = await res.json();
                        setSelectedAuthors(data.writers.map(w => w.id));
                    }
                } catch (err) {
                    console.error("Помилка завантаження авторів книги:", err);
                }
            };
            fetchBookAuthors();
        }
    }, [book]);

    // ЗАВАНТАЖЕННЯ ВИБРАНИХ ЖАНРІВ ПРИ РЕДАГУВАННІ (якщо книга вже завантажена)
    useEffect(() => {
        if (mode === "edit" && book) {
            const fetchGenres = async () => {
                try {
                    const res = await requestWithRefresh(`http://localhost:5000/api/genres/${id}`, {
                        method: "GET",
                        headers: {
                            "Authorization": `Bearer ${localStorage.getItem("token")}`
                        }
                    });
                    if (res.ok) {
                        const data = await res.json();
                        setSelectedGenres(data.genres.map(g => g.id));
                    }
                } catch (err) {
                    console.error("Помилка завантаження жанрів:", err);
                }
            };
            fetchGenres();
        }
    }, [book]);

    // Завантаження списків авторів та жанрів для вибору (для обох режимів)
    useEffect(() => {
        const fetchData = async () => {
            try {
                const [authRes, genRes] = await Promise.all([
                    requestWithRefresh("http://localhost:5000/api/writers"),
                    requestWithRefresh("http://localhost:5000/api/genres")
                ]);
                const authData = await authRes.json();
                const genData = await genRes.json();

                if (authRes.ok) setAuthorsList(authData.writers || []);
                if (genRes.ok) setGenresList(genData.genres || []);
            } catch (err) {
                console.error("Помилка завантаження списків:", err);
            }
        };
        fetchData();
    }, []);

    const handleAddItem = (itemId, setSelected, currentSelected) => {
        if (itemId && !currentSelected.includes(itemId)) {
            setSelected([...currentSelected, itemId]);
        }
    };

    const handleRemoveItem = (itemId, setSelected, currentSelected) => {
        setSelected(currentSelected.filter(item => item !== itemId));
    };

    // УНІВЕРСАЛЬНИЙ ОБРОБНИК ВІДПРАВКИ
    const handleSubmit = async (e) => {
        e.preventDefault();
        const bookData = {
            original_name: book?.original_name || "",
            ukrainian_name: book?.ukrainian_name || "",
            year: book?.year || "",
            status: book?.status || "В процесі",
            authors: selectedAuthors, // Передаємо масив напряму
            genres: selectedGenres,   // Передаємо масив напряму
            volumes: book?.volumes || 1,
            chapters: book?.chapters || 0,
            extras: book?.extras || 0,
            description: book?.description || "",
            preview: book?.preview || "",
            text: book?.text || ""
        };

        const url = mode === "edit"
            ? `http://localhost:5000/api/book/update/${id}`
            : "http://localhost:5000/api/book/create";

        const method = mode === "edit" ? "PUT" : "POST";

        try {
            const res = await requestWithRefresh(url, {
                method: method,
                body: JSON.stringify(bookData),
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${localStorage.getItem("token")}`
                }
            });

            if (res.ok) {
                const data = await res.json();
                alert(mode === "edit" ? "Книгу оновлено!" : "Книгу створено!");
                navigate(`/book/${id || data.bookId}`)
            } else {
                const error = await res.json();
                alert(`Помилка: ${error.message}`);
            }
        } catch (err) {
            console.error("Помилка відправки:", err);
        }
    };

    return (
        <div className="create-book-page">
            <h2 className="create-book__title">
                {mode === "edit" ? "Редагувати книгу" : "Додати нову книгу"}
            </h2>

            <form onSubmit={handleSubmit} className="create-book__form">
                {/* Оригінальна назва */}
                <div className="create-book__group">
                    <label className="create-book__label">Оригінальна назва книги:</label>
                    <input
                        className="create-book__input"
                        type="text"
                        value={book?.original_name || ""}
                        onChange={(e) => setBook({ ...book, original_name: e.target.value })}
                        required
                    />
                </div>
                {/* Українська назва */}
                <div className="create-book__group">
                    <label className="create-book__label">Українська назва книги:</label>
                    <input
                        className="create-book__input"
                        type="text"
                        value={book?.ukrainian_name || ""}
                        onChange={(e) => setBook({ ...book, ukrainian_name: e.target.value })}
                        required
                    />
                </div>
                {/* Рік видання */}
                <div className="create-book__group">
                    <label className="create-book__label">Рік видання:</label>
                    <input
                        className="create-book__input"
                        type="number"
                        value={book?.year || ""}
                        onChange={(e) => setBook({ ...book, year: e.target.value })}
                        required
                    />
                </div>
                {/* Статус */}
                <div className="create-book__group">
                    <label className="create-book__label">Статус перекладу:</label>
                    <select
                        className="create-book__select"
                        value={book?.status || "В процесі"}
                        onChange={(e) => setBook({ ...book, status: e.target.value })}
                    >
                        <option value="В процесі">В процесі</option>
                        <option value="Завершено">Завершено</option>
                    </select>
                </div>
                {/* Автори */}
                <div className="create-book__group">
                    <label className="create-book__label">Автори:</label>
                    <select
                        className="create-book__select"
                        onChange={(e) => handleAddItem(e.target.value, setSelectedAuthors, selectedAuthors)}
                        value=""
                    >
                        <option value="">-- Додати автора --</option>
                        {authorsList.map(author => (
                            <option key={author.id} value={author.id}>{author.full_name}</option>
                        ))}
                    </select>
                    <div className="selected-items-tags">
                        {selectedAuthors.map((a, index) => {
                            const author = authorsList.find(au => au.id === parseInt(a));
                            return (
                                <span key={index} className="tag">
                                    {author?.full_name || "Завантаження..."}
                                    <button type="button" onClick={() => handleRemoveItem(author.id, setSelectedAuthors, selectedAuthors)}>×</button>
                                </span>
                            );
                        })}
                    </div>
                </div>

                {/* Жанри */}
                <div className="create-book__group">
                    <label className="create-book__label">Жанри:</label>
                    <select
                        className="create-book__select"
                        onChange={(e) => handleAddItem(e.target.value, setSelectedGenres, selectedGenres)}
                        value=""
                    >
                        <option value="">-- Додати жанр --</option>
                        {genresList.map(genre => (
                            <option key={genre.id} value={genre.id}>{genre.genre}</option>
                        ))}
                    </select>
                    <div className="selected-items-tags">
                        {selectedGenres.map((g, index) => {
                            const genre = genresList.find(gr => gr.id === parseInt(g));
                            return (
                                <span key={index} className="tag">
                                    {genre?.genre || "Завантаження..."}
                                    <button type="button" onClick={() => handleRemoveItem(genre.id, setSelectedGenres, selectedGenres)}>×</button>
                                </span>
                            );
                        })}
                    </div>
                </div>

                {/* Кількість томів */}
                <div className="create-book__group">
                    <label className="create-book__label">Кількість томів:</label>
                    <input
                        type="number"
                        className="create-book__input"
                        value={book?.volumes || 1}
                        onChange={(e) => setBook({ ...book, volumes: parseInt(e.target.value) })}
                        min="1"
                    />
                </div>
                {/* Кількість глав */}
                <div className="create-book__group">
                    <label className="create-book__label">Кількість глав:</label>
                    <input
                        type="number"
                        className="create-book__input"
                        value={book?.chapters || 0}
                        onChange={(e) => setBook({ ...book, chapters: parseInt(e.target.value) })}
                        min="0"
                    />
                </div>
                {/* Екстри */}
                <div className="create-book__group">
                    <label className="create-book__label">Екстри:</label>
                    <input
                        type="number"
                        className="create-book__input"
                        value={book?.extras || 0}
                        onChange={(e) => setBook({ ...book, extras: parseInt(e.target.value) })}
                        min="0"
                    />
                </div>

                {/* Опис */}
                <div className="create-book__group">
                    <label className="create-book__label">Опис книги:</label>
                    <textarea
                        className="create-book__textarea"
                        value={book?.description || ""}
                        onChange={(e) => setBook({ ...book, description: e.target.value })}
                    />
                </div>
                {/* Обкладинка */}
                <div className="create-book__group">
                    <label className="create-book__label">Обкладинка (Посилання на Google Drive):</label>

                    <div className="create-book__input-wrapper">
                        <input
                            className="create-book__input" // Використовуйте свій стандартний клас для інпутів
                            type="text"
                            placeholder="Вставте посилання на зображення..."
                            value={book?.preview || ""}
                            onChange={(e) => setBook({ ...book, preview: e.target.value })}
                        />
                    </div>

                    {/* Попередній перегляд, якщо посилання вставлено */}
                    {book?.preview && (
                        <div className="current-file-info">
                            <span className="status-ready">✓ Посилання додано. </span>
                            <a href={book.preview} target="_blank" rel="noreferrer">
                                Переглянути за посиланням
                            </a>
                        </div>
                    )}
                </div>

                {/* Текстовий файл або посилання */}
                <div className="create-book__group">
                    <label className="create-book__label">Текстовий файл (Посилання на Google Drive):</label>
                    <div className="create-book__input-wrapper">
                        <input
                            className="create-book__input" // Використовуйте свій стандартний клас для інпутів
                            type="text"
                            placeholder="Вставте посилання на текстовий файл..."
                            value={book?.text || ""}
                            onChange={(e) => setBook({ ...book, text: e.target.value })}
                        />
                    </div>
                    {/* Попередній перегляд, якщо посилання вставлено */}
                    {book?.text && (
                        <div className="current-file-info">
                            <span className="status-ready">✓ Посилання додано. </span>
                            <a href={book.text} target="_blank" rel="noreferrer">
                                Переглянути за посиланням
                            </a>
                        </div>
                    )}
                </div>

                <button type="submit" className="create-book__submit-btn">
                    {mode === "edit" ? "Зберегти зміни" : "Створити книгу"}
                </button>
            </form>
        </div>
    );
}

export default CreateBookPage;