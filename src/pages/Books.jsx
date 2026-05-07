import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import BookCard from "./BookCard";
import '../styles/components/_books.css';
import '@fortawesome/fontawesome-free/css/all.min.css';

function BooksPage() {
    const navigate = useNavigate();
    const [allBooks, setAllBooks] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [genresList, setGenresList] = useState([]);
    const [selectedGenre, setSelectedGenre] = useState(null);

    // --- СТАН ДЛЯ ПАГІНАЦІЇ ---
    const [currentPage, setCurrentPage] = useState(1);
    const booksPerPage = 10;

    // --- Логіка токенів (без змін) ---
    let isRefreshing = false;
    let refreshSubscribers = [];
    const subscribeTokenRefresh = (cb) => refreshSubscribers.push(cb);
    const onRefreshed = (token) => {
        refreshSubscribers.map((cb) => cb(token));
        refreshSubscribers = [];
    };

    const requestWithRefresh = async (url, options = {}) => {
        const makeRequest = (token) =>
            fetch(url, {
                ...options,
                headers: {
                    ...(options.headers || {}),
                    Authorization: `Bearer ${token || localStorage.getItem("token")}`,
                },
            });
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
                        onRefreshed(data.accessToken);
                    } else { throw new Error(); }
                } catch (err) {
                    isRefreshing = false;
                    localStorage.removeItem("token");
                    window.location.href = "/";
                    return res;
                }
            }
            return new Promise((resolve) => {
                subscribeTokenRefresh((token) => resolve(makeRequest(token)));
            });
        }
        return res;
    };

    // Декодуємо токен для отримання інформації про користувача
    const token = localStorage.getItem("token");
    const currentUser = jwtDecode(token);
    const isAdmin = currentUser.admin === true;

    // Завантажуємо жанри ОДИН раз при монтуванні
    useEffect(() => {
        const fetchGenres = async () => {
            try {
                const res = await requestWithRefresh("http://localhost:5000/api/genres");
                const data = await res.json();
                if (res.ok) setGenresList(data.genres || []);
            } catch (err) { console.error(err); }
        };
        fetchGenres();
    }, []);

    // Завантажуємо книги щоразу, коли змінюється selectedGenre
    useEffect(() => {
        const fetchBooks = async () => {
            try {
                // Формуємо URL: якщо жанр обрано, додаємо його як query-параметр
                let url = "http://localhost:5000/api/books";
                if (selectedGenre) {
                    url += `?genreId=${selectedGenre}`;
                }

                const res = await requestWithRefresh(url);
                const data = await res.json();
                if (res.ok) {
                    setAllBooks(data.books || []);
                }
            } catch (err) {
                console.error("Помилка завантаження книг:", err);
            }
        };

        fetchBooks();
    }, [selectedGenre]);

    // Фронтенд-фільтрація ТІЛЬКИ для пошуку
    const filteredBooks = useMemo(() => {
        return allBooks.filter(book =>
            book.ukrainian_name.toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [searchTerm, allBooks]);

    // Логіка пагінації
    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, selectedGenre]);

    const totalPages = Math.ceil(filteredBooks.length / booksPerPage);

    const currentBooks = useMemo(() => {
        const lastIndex = currentPage * booksPerPage;
        const firstIndex = lastIndex - booksPerPage;
        return filteredBooks.slice(firstIndex, lastIndex);
    }, [currentPage, filteredBooks]);

    const handlePageChange = (pageNumber) => {
        setCurrentPage(pageNumber);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    return (
        <div className="books-page">
            <header className="books-header">
                <h1 className="books-title">Бібліотека</h1>

                <div className="search-container">
                    <i className="fas fa-search search-icon"></i>
                    <input
                        type="text"
                        className="search-input"
                        placeholder="Пошук за назвою..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                <div className="genres-list">
                    <button
                        className={`genre-badge ${!selectedGenre ? 'active' : ''}`}
                        onClick={() => setSelectedGenre(null)}
                    >
                        Усі жанри
                    </button>
                    {genresList.map(genre => (
                        <button
                            key={genre.id}
                            className={`genre-badge ${selectedGenre === genre.id ? 'active' : ''}`}
                            onClick={() => setSelectedGenre(genre.id)}
                        >
                            {genre.genre}
                        </button>
                    ))}
                </div>
            </header>

            <div className="books-grid">
                {currentBooks.length > 0 ? (
                    currentBooks.map(book => (
                        <BookCard
                            key={book.id}
                            id={book.id}
                            preview={book.preview}
                            ukrainian_name={book.ukrainian_name}
                            author={book.author.map(a => a.full_name).join(", ")}
                        />
                    ))
                ) : (
                    <div className="no-results">
                        <p>На жаль, за вашим запитом нічого не знайдено.</p>
                    </div>
                )}
            </div>

            {totalPages > 1 && (
                <div className="pagination">
                    <button disabled={currentPage === 1} onClick={() => handlePageChange(currentPage - 1)} className="page-btn">
                        <i className="fas fa-chevron-left"></i>
                    </button>

                    {[...Array(totalPages)].map((_, index) => (
                        <button
                            key={index + 1}
                            onClick={() => handlePageChange(index + 1)}
                            className={`page-btn ${currentPage === index + 1 ? 'active' : ''}`}
                        >
                            {index + 1}
                        </button>
                    ))}

                    <button disabled={currentPage === totalPages} onClick={() => handlePageChange(currentPage + 1)} className="page-btn">
                        <i className="fas fa-chevron-right"></i>
                    </button>
                </div>
            )}
            {/* Кнопка додавання */}
            {isAdmin && (
                <button
                    className="page-books__btn--add"
                    onClick={() => navigate(`/upload/book/`, { state: { mode: "create" } })}
                    title="Додати нову книгу"
                >
                    +
                </button>
            )}
        </div>
    );
}

export default BooksPage;