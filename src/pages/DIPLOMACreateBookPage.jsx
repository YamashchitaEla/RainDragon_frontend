import React, { useEffect, useState } from "react"; // Виправив імпорт (прибрав 'use')
import { useParams, useLocation, useNavigate } from "react-router-dom";
import '../styles/components/_create-book.css';

function CreateBookPage() {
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

    const [coverFile, setCoverFile] = useState(null);
    const [textFile, setTextFile] = useState(null);

    const requestWithRefresh = async (url, options = {}) => {
        const makeRequest = () =>
            fetch(url, {
                ...options,
                headers: {
                    ...(options.headers || {}),
                    Authorization: `Bearer ${localStorage.getItem("token")}`,
                },
            });

        let res = await makeRequest();

        if (res.status === 401) {
            const refreshRes = await fetch("http://localhost:5000/api/refresh", {
                method: "POST",
                credentials: "include",
            });

            if (refreshRes.ok) {
                const data = await refreshRes.json();
                localStorage.setItem("token", data.accessToken);
                res = await makeRequest();
            } else {
                localStorage.removeItem("token");
                window.location.href = "/";
            }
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
        if (book) {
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
        const formData = new FormData();
        formData.append("originalName", book?.original_name || "");
        formData.append("ukrainianName", book?.ukrainian_name || "");
        formData.append("year", book?.year || "");
        formData.append("status", book?.status || "В процесі");
        selectedAuthors.forEach(authorId => formData.append("authors[]", authorId));
        selectedGenres.forEach(genreId => formData.append("genres[]", genreId));
        formData.append("volumes", book?.volumes || 1);
        formData.append("chapters", book?.chapters || 0);
        formData.append("extras", book?.extras || "");
        formData.append("description", description || "");

        // Обкладинка
        if (coverFile) {
            // Якщо користувач обрав новий файл
            formData.append("preview", coverFile);
        } else if (book?.preview) {
            // Якщо файлу немає, але є існуюче посилання в об'єкті книги
            // Відправляємо його як рядок, щоб бекенд знав, що файл не змінився або це лінк
            formData.append("preview", book.preview);
        }

        // Текстовий файл (Google Drive Link або Локальний файл)
        if (textFile) {
            // Якщо користувач обрав новий файл з диска
            formData.append("text", textFile);
        } else if (book?.text) {
            // Якщо файлу немає, але є існуюче посилання в об'єкті книги
            // Відправляємо його як рядок, щоб бекенд знав, що файл не змінився або це лінк
            formData.append("text", book.text);
        }

        const url = mode === "edit"
            ? `http://localhost:5000/api/books/update/${id}`
            : "http://localhost:5000/api/books/create";

        const method = mode === "edit" ? "PUT" : "POST";

        try {
            const res = await requestWithRefresh(url, {
                method: method,
                body: formData
            });

            if (res.ok) {
                alert(mode === "edit" ? "Книгу оновлено!" : "Книгу створено!");
                navigate("/catalog");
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
                        required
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
                        required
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
                        required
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
                    <label className="create-book__label">Обкладинка (Google Drive або завантажити):</label>
                    {/* Показуємо поточне посилання, якщо воно є в базі і новий файл не обрано */}
                    {mode === "edit" && book?.preview && !coverFile && (
                        <div className="current-file-info">
                            <span>Поточне посилання: </span>
                            <a href={book.preview} target="_blank" rel="noreferrer">Переглянути на Drive</a>
                        </div>
                    )}  
                    <div className="create-book__file-wrapper">
                        <label className="create-book__file-button">
                            {coverFile ? "Файл обрано" : "Завантажити нову обкладинку"}
                            <input
                                type="file"
                                accept="image/*"
                                style={{ display: 'none' }}
                                onChange={(e) => {
                                    setCoverFile(e.target.files[0]);
                                }}
                            />
                        </label>
                        {coverFile && <span className="create-book__file-name">{coverFile.name}</span>}
                        {/* Кнопка скасування обраного локального файлу */}
                        {coverFile && (
                            <button className="create-book__file-button" type="button" onClick={() => setCoverFile(null)}>
                                Скинути (повернути лінк)
                            </button>
                        )}
                    </div>
                </div>

                {/* Текстовий файл або посилання */}
                <div className="create-book__group">
                    <label className="create-book__label">Файл з текстом (Google Drive або завантажити):</label>

                    {/* Показуємо поточне посилання, якщо воно є в базі і новий файл не обрано */}
                    {mode === "edit" && book?.text && !textFile && (
                        <div className="current-file-info">
                            <span>Поточне посилання: </span>
                            <a href={book.text} target="_blank" rel="noreferrer">Переглянути на Drive</a>
                        </div>
                    )}

                    <div className="create-book__file-wrapper">
                        <label className="create-book__file-button">
                            {textFile ? "Файл обрано" : "Завантажити новий файл"}
                            <input
                                type="file"
                                accept=".epub"
                                style={{ display: 'none' }}
                                onChange={(e) => {
                                    setTextFile(e.target.files[0]);
                                }}
                            />
                        </label>
                        {textFile && <span className="create-book__file-name">{textFile.name}</span>}

                        {/* Кнопка скасування обраного локального файлу */}
                        {textFile && (
                            <button className="create-book__file-button" type="button" onClick={() => setTextFile(null)}>
                                Скинути (повернути лінк)
                            </button>
                        )}
                    </div>
                </div>

                <button type="submit" className="create-book__submit-btn">
                    {mode === "edit" ? "Зберегти зміни" : "Створити книгу"}
                </button>
            </form>
        </div>
    );
}

export default CreateBookPage;