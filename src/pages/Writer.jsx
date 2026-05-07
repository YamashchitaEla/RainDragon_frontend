import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import BookCard from "./BookCard";
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import '../styles/components/_writer.css';

function Writer() {
    const { id } = useParams();
    const navigate = useNavigate();
    dayjs.extend(utc);

    const [author, setAuthor] = useState(null);
    const [authorBooks, setAuthorBooks] = useState([]);
    const [isAdmin, setIsAdmin] = useState(false); // Стан для адміна

    // Перевірка ролі при завантаженні або зміні токена
    useEffect(() => {
        const token = localStorage.getItem("token");
        if (token) {
            try {
                const decoded = jwtDecode(token);
                // Припускаємо, що в токені роль лежить у полі role
                if (decoded.admin === true) {
                    setIsAdmin(true);
                }
            } catch (err) {
                console.error("Помилка декодування токена:", err);
            }
        }
    }, []);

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

    useEffect(() => {
        const fetchAuthorData = async () => {
            try {
                const authorRes = await requestWithRefresh(`http://localhost:5000/api/writer/${id}`);
                const authorData = await authorRes.json();
                if (authorRes.ok) setAuthor(authorData.writer);

                const booksRes = await requestWithRefresh(`http://localhost:5000/api/books/author/${id}`);
                const booksData = await booksRes.json();
                if (booksRes.ok) setAuthorBooks(booksData.books || []);
            } catch (err) {
                console.error("Помилка завантаження профілю автора:", err);
            }
        };

        fetchAuthorData();
    }, [id]);


    const handleDeleteWriter = async (writerId) => {
        if (!window.confirm("Ви впевнені, що хочете видалити цього автора?")) return;
        try {
            const res = await requestWithRefresh(`http://localhost:5000/api/writer/delete/${writerId}`, {
                method: "DELETE",
                headers: {
                    "Authorization": `Bearer ${localStorage.getItem("token")}`
                }
            });
            if (res.ok) {
                alert("Автор успішно видален.");
                navigate("/main");
            } else {
                const errorData = await res.json();
                console.error("Помилка сервера:", errorData.message);
                alert(`Не вдалося видалити автора: ${errorData.message}`);
            }
        } catch (err) {
            console.error("Критична помилка при видаленні:", err);
        }
    };

    if (!author) return <div className="error">Автора не знайдено</div>;
    return (
        <div className="author-page">
            <div className="author-header">
                <div className="author-header__info">
                    <h2 className="author-header__name">
                        {author.full_name}
                    </h2>

                    <div className="author-header__details">
                        <p><strong><i className="fas fa-birthday-cake"></i> Дата народження:</strong> {author.birthday}</p>
                    </div>
                </div>
                {isAdmin && (
                    <div className="page-writer__admin-controls">
                        <button
                            className="page-writer__control-btn page-writer__control-btn--edit"
                            onClick={() => navigate(`/upload/writer/${author.id}`, { state: { mode: "edit" } })}
                            title="Редагувати"
                            >
                            <i className="fas fa-edit"></i>
                        </button>
                        <button
                            className="page-writer__control-btn page-writer__control-btn--delete"
                            onClick={() => handleDeleteWriter(author.id)}
                            title="Видалити"
                            >
                            <i className="fas fa-trash"></i>
                        </button>
                    </div>
                )}
            </div>

            <div className="author-content">
                <h3 className="author-content__title">
                    <i className="fas fa-book"></i> Бібліографія ({authorBooks.length})
                </h3>

                {authorBooks.length > 0 ? (
                    <div className="author-content__list">
                        {authorBooks.map(book => (
                            <BookCard
                                key={book.id}
                                preview={book.preview}
                                ukrainian_name={book.ukrainian_name}
                                author={book.author.map(a => a.full_name).join(", ")}
                                id={book.id}
                            />
                        ))}
                    </div>
                ) : (
                    <p className="author-content__empty">У цього автора поки немає опублікованих книг.</p>
                )}
            </div>
        </div>
    );
}

export default Writer;