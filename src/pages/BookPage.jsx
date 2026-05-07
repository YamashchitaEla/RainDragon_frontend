import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import Comment from "./Comment";
import '../styles/components/_book-page.css';
import '@fortawesome/fontawesome-free/css/all.min.css';

function BookPage() {
    // Дані находяться в URL
    const { id } = useParams();

    // Декодуємо токен для отримання інформації про користувача
    const token = localStorage.getItem("token");
    const currentUser = jwtDecode(token);
    const isAdmin = currentUser.admin === true;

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

    const navigate = useNavigate();
    const [book, setBook] = useState(null);

    const [rating, setRating] = useState(0);
    const [hover, setHover] = useState(0);
    useEffect(() => {
        const fetchBook = async () => {
            try {
                const res = await requestWithRefresh(`http://localhost:5000/api/${id}`, {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${localStorage.getItem("token")}`
                    }
                });
                const data = await res.json();

                if (res.ok) {
                    setBook(data.bookInfo || null);
                } else {
                    console.error("Сервер повернув помилку:", data.message);
                }

            } catch (err) {
                console.error("Помилка завантаження книги:", err);
            }
        };

        fetchBook();
    }, [id]);

    const [genres, setGenres] = useState([]);
    useEffect(() => {
        const fetchGenres = async () => {
            try {
                const res = await requestWithRefresh(`http://localhost:5000/api/genres/${id}`, {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${localStorage.getItem("token")}`
                    }
                });
                const data = await res.json();

                if (res.ok) {
                    setGenres(data.genres || null);
                } else {
                    console.error("Сервер повернув помилку:", data.message);
                }

            } catch (err) {
                console.error("Помилка завантаження жанрів:", err);
            }
        };

        fetchGenres();
    }, []);

    const handleDeleteBook = async (bookId) => {
        if (!window.confirm("Ви впевнені, що хочете видалити цю книгу?")) return;
        try {
            const res = await requestWithRefresh(`http://localhost:5000/api/book/delete/${bookId}`, {
                method: "DELETE",
                headers: {
                    "Authorization": `Bearer ${localStorage.getItem("token")}`
                }
            });
            if (res.ok) {
                alert("Книга успішно видалена.");
                navigate("/main");
            } else {
                const errorData = await res.json();
                console.error("Помилка сервера:", errorData.message);
                alert(`Не вдалося видалити книгу: ${errorData.message}`);
            }
        } catch (err) {
            console.error("Критична помилка при видаленні:", err);
        }
    };

    const [userStatus, setUserStatus] = useState("");
    // Завантажуємо статус користувача для цієї книги 
    // Завантажуємо статус користувача для цієї книги 
    useEffect(() => {
        const fetchUserStatus = async () => {
            const token = localStorage.getItem("token");
            if (!token || !id) return; // Не робимо запит, якщо немає токена або ID книги

            try {
                const decoded = jwtDecode(token);
                const userId = decoded.userId;

                // Використовуємо id з useParams() замість book?.id
                const res = await requestWithRefresh(`http://localhost:5000/api/watchlist/${userId}/${id}`, {
                    method: "GET"
                });

                if (res.ok) {
                    const data = await res.json();
                    // Важливо: перевірте, яке саме поле повертає ваш бекенд (status чи watchList)
                    setUserStatus(data.watchlist?.status || "");
                }
            } catch (err) {
                console.error("Помилка завантаження статусу користувача:", err);
            }
        };

        fetchUserStatus();
    }, [id]); // Залежність тільки від ID книги з URL

    const handleStatusChange = async (newStatus) => {
        const token = localStorage.getItem("token");
        if (!token) return;

        try {
            const decoded = jwtDecode(token);
            const res = await requestWithRefresh(`http://localhost:5000/api/watchlist/update`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    userId: decoded.userId,
                    novelId: id,
                    status: newStatus
                })
            });

            if (res.ok) {
                setUserStatus(newStatus);
            }
        } catch (err) {
            console.error("Помилка оновлення статусу:", err);
        }
    };

    const [newComment, setNewComment] = useState("");
    const handleAddComment = async () => {
        // 1. Валідація вводу
        if (!newComment.trim()) return;

        try {
            // Отримуємо актуальний токен з localStorage
            const token = localStorage.getItem("token");
            if (!token) {
                alert("Будь ласка, увійдіть в систему, щоб залишити коментар");
                return;
            }

            // Декодуємо ID користувача (можна зробити це безпосередньо перед запитом)
            const decoded = jwtDecode(token);
            const userId = decoded.userId;

            // 2. Використовуємо функцію-обгортку замість звичайного fetch
            const res = await requestWithRefresh(`http://localhost:5000/api/comments`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    // Важливо: заголовок буде автоматично оновлений всередині обгортки, якщо спрацює refresh
                    "Authorization": `Bearer ${localStorage.getItem("token")}`
                },
                body: JSON.stringify({
                    parent_id: null,
                    author_id: userId,
                    novel_id: id,
                    rate: rating,
                    text: newComment
                })
            });

            // 3. Обробка відповіді
            if (res.ok) {
                const data = await res.json();

                // Оновлюємо стейт коментарів (новий коментар йде на початок списку)
                setComments(prev => [data.comment, ...prev]);

                // Очищуємо поля
                setNewComment("");
                setRating(0);
                setHover(0);
            } else {
                const errorData = await res.json();
                console.error("Помилка сервера:", errorData.message);
                alert(`Не вдалося додати коментар: ${errorData.message}`);
            }

        } catch (err) {
            console.error("Критична помилка при відправці:", err);
            // Якщо помилка в jwtDecode (невалідний токен)
            if (err.message.includes("Invalid token")) {
                localStorage.removeItem("token");
                navigate("/login");
            }
        }
    };

    const [comments, setComments] = useState([]);
    useEffect(() => {
        const fetchComments = async () => {
            try {
                const res = await requestWithRefresh(`http://localhost:5000/api/comments/${id}`, {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${localStorage.getItem("token")}`
                    }
                });
                const data = await res.json();

                if (res.ok) {
                    setComments(data.comments || []);
                } else {
                    console.error("Сервер повернув помилку:", data.message);
                }

            } catch (err) {
                console.error("Помилка завантаження коментарів:", err);
            }
        };

        fetchComments();
    }, [id]);

    const handleDeleteComment = async (commentId) => {
        try {
            const res = await requestWithRefresh(`http://localhost:5000/api/comments/${commentId}`, {
                method: "DELETE",
                headers: {
                    // Краще брати токен прямо тут, щоб обгортка могла підставити свіжий
                    "Authorization": `Bearer ${localStorage.getItem("token")}`
                }
            });

            if (res.ok) {
                // Рекурсивна функція для видалення коментаря з будь-якого рівня вкладеності
                const removeById = (list, id) => {
                    return list
                        .filter(c => c.id !== id) // Видаляємо, якщо ID збігається
                        .map(c => ({
                            ...c,
                            replies: c.replies ? removeById(c.replies, id) : [] // Шукаємо у відповідях
                        }));
                };

                setComments(prev => removeById(prev, commentId));
            } else {
                const errorData = await res.json();
                alert(`Помилка видалення: ${errorData.message}`);
            }
        } catch (err) {
            console.error("Помилка при видаленні:", err);
            alert("Не вдалося видалити коментар. Перевірте з'єднання з сервером.");
        }
    };

    const handleUpdateComment = async (commentId, newText) => {
        try {
            const res = await requestWithRefresh(`http://localhost:5000/api/comments/${commentId}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${localStorage.getItem("token")}`
                },
                body: JSON.stringify({ text: newText }) // Відправляємо новий текст
            });

            if (res.ok) {
                // Оскільки сервер повертає лише {"success":true...}, 
                // ми просто використовуємо наш локальний newText для оновлення стейту

                const updateById = (list) => {
                    return list.map(c => {
                        if (c.id === commentId) {
                            // Оновлюємо текст локально
                            return { ...c, text: newText };
                        }
                        if (c.replies && c.replies.length > 0) {
                            return { ...c, replies: updateById(c.replies) };
                        }
                        return c;
                    });
                };

                setComments(prev => updateById([...prev]));
            } else {
                const errorData = await res.json();
                alert(`Помилка: ${errorData.message}`);
            }
        } catch (err) {
            console.error("Помилка при оновленні:", err);
        }
    };

    const handleReplySubmit = async (parentId, replyText, replyRating) => {
        // Логіка додавання відповіді дуже схожа на додавання нового коментаря, але з parent_id
        if (!replyText.trim()) return;
        try {
            const token = localStorage.getItem("token");
            if (!token) {
                alert("Будь ласка, увійдіть в систему, щоб залишити коментар");
                return;
            }
            const decoded = jwtDecode(token);
            const userId = decoded.userId;
            const res = await requestWithRefresh(`http://localhost:5000/api/comments`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${localStorage.getItem("token")}`
                },
                body: JSON.stringify({
                    parent_id: parentId,
                    author_id: userId,
                    novel_id: id,
                    rate: replyRating,
                    text: replyText
                })
            });
            // 3. Обробка відповіді
            if (res.ok) {
                const data = await res.json();
                const newReply = data.comment;

                // Створюємо функцію для пошуку батька та вставки відповіді
                const insertReply = (list, parentId, reply) => {
                    return list.map(c => {
                        if (c.id === parentId) {
                            // Знайшли батька — додаємо відповідь у початок або кінець його списку replies
                            return {
                                ...c,
                                replies: [reply, ...(c.replies || [])]
                            };
                        }
                        // Якщо у цього коментаря є свої відповіді, шукаємо в них (рекурсія)
                        if (c.replies && c.replies.length > 0) {
                            return {
                                ...c,
                                replies: insertReply(c.replies, parentId, reply)
                            };
                        }
                        return c;
                    });
                };

                setComments(prev => {
                    // Якщо parent_id немає — це основний коментар, додаємо в корінь
                    if (!parentId) {
                        return [newReply, ...prev];
                    }
                    // Якщо є parent_id — шукаємо куди вставити
                    return insertReply(prev, parentId, newReply);
                });

                // Очищення полів (якщо потрібно)
                setNewComment("");
            } else {
                const errorData = await res.json();
                console.error("Помилка сервера:", errorData.message);
                alert(`Не вдалося додати коментар: ${errorData.message}`);
            }

        } catch (err) {
            console.error("Критична помилка при відправці:", err);
            // Якщо помилка в jwtDecode (невалідний токен)
            if (err.message.includes("Invalid token")) {
                localStorage.removeItem("token");
                navigate("/login");
            }
        }
    };

    const averageRating = (() => {
        const collectRatings = (list) => {
            let allRatings = [];

            list.forEach(comment => {
                if (comment.rate && comment.rate > 0) {
                    allRatings.push(Number(comment.rate));
                }

                if (comment.replies && comment.replies.length > 0) {
                    allRatings = [...allRatings, ...collectRatings(comment.replies)];
                }
            });

            return allRatings;
        };

        // Отримуємо масив усіх оцінок з усіх рівнів
        const allRatingsArray = collectRatings(comments);

        // Рахуємо середнє арифметичне
        if (allRatingsArray.length === 0) return 0;

        const sum = allRatingsArray.reduce((acc, current) => acc + current, 0);
        return (sum / allRatingsArray.length).toFixed(1);
    })();


    return (
        <div className="page-book">
            <div className="page-book__info">
                <div className="page-book__info__preview">
                    <img src={book?.preview} loading="lazy" alt={book?.ukrainian_name} className="page-book__book-preview" />
                </div>
                <div className="page-book__info__info">
                    <h3 className="page-book__info__book-title">{book?.ukrainian_name}</h3>
                    <h3 className="page-book__info__book-title">{book?.original_name}</h3>
                    <div className="page-book__rating-display" style={{ marginBottom: '10px' }}>
                        {[...Array(5)].map((_, i) => (
                            <i key={i} className={`${i < Math.round(averageRating) ? "fas" : "far"} fa-star`} style={{ color: "#A0735E" }} />
                        ))}
                        <span className="page-book__rating-value" style={{ marginLeft: '8px' }}>{averageRating > 0 ? averageRating : "0.0"}</span>
                    </div>
                    <p className="page-book__info__book-info">
                        {book?.author?.length > 1 ? "Автори: " : "Автор: "}
                        {book?.author?.map((a, index) => (
                            <span key={index} className="page-book__info__author" onClick={() => navigate(`/author/${a.id}`)}>
                                {a.full_name}
                                {index < book.author.length - 1 && ", "}
                            </span>
                        ))}
                    </p>
                    <p className="page-book__info__book-info">Рік випуску: {book?.year}</p>
                    <p className="page-book__info__book-info">Статус перекладу:
                        <span className={`page-book__info__book-info ${book?.status === 'В процесі' ? 'status_process' : 'status_finish'}`}>
                            {book?.status}
                        </span>
                    </p>
                </div>
                <div className="page-book__actions">
                    {/* Кнопка читання - рендериться тільки якщо є текст */}
                    {book?.text ? (
                        <button
                            className="page-book__read-btn"
                            onClick={() => navigate(`/book/reading/${book.id}`)}
                        >
                            <i className="fas fa-book-open"></i> Читати онлайн
                        </button>
                    ) : (
                        <button className="page-book__read-btn page-book__read-btn--disabled" disabled title="Текст ще не додано">
                            <i className="fas fa-hourglass-start"></i> Очікується текст
                        </button>
                    )}

                    <div className="page-book__status-container" style={{ marginTop: "15px" }}>
                        <select
                            value={userStatus}
                            onChange={(e) => handleStatusChange(e.target.value)}
                            className="page-book__status-select">
                            <option value="">Додати до списку</option>
                            <option value="Заплановано">Заплановано</option>
                            <option value="В процесі">В процесі</option>
                            <option value="Прочитано">Прочитано</option>
                        </select>
                    </div>
                    {/* Адмін-панель керування */}
                    {isAdmin && (
                        <div className="page-book__admin-controls">
                            <button
                                className="page-book__control-btn page-book__control-btn--edit"
                                onClick={() => navigate(`/upload/book/${book.id}`, { state: { mode: "edit" } })}
                                title="Редагувати"
                            >
                                <i className="fas fa-edit"></i>
                            </button>
                            <button
                                className="page-book__control-btn page-book__control-btn--delete"
                                onClick={() => handleDeleteBook(book.id)}
                                title="Видалити"
                            >
                                <i className="fas fa-trash"></i>
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <div className="page-book__info__genres">
                {genres?.map((genre, index) => (
                    <p key={index} className="page-book__info__genres_text">
                        {genre.genre}
                    </p>
                ))}
            </div>

            <div className="page-book__info__description">
                <p className="page-book__info__desc_text">{book?.description}</p>
            </div>

            <div className="page-book__comments">
                <h3 className="page-book__comments-title">Коментарі</h3>
                {/* Поле створення нового коментаря */}
                <div className="page-book__comment-create">
                    <div className="page-book__star-rating">
                        {/*// Створюємо 5 зірок для рейтингу [undefined, undefined, undefined, undefined, undefined], які можна клікати та наводити мишкою*/}
                        {[...Array(5)].map((_, index) => {
                            const ratingValue = index + 1;
                            return (
                                <i
                                    key={ratingValue}
                                    className={`${ratingValue <= (hover || rating) ? "fas" : "far"
                                        } fa-star`}
                                    onClick={() => setRating(ratingValue)}
                                    onMouseEnter={() => setHover(ratingValue)}
                                    onMouseLeave={() => setHover(0)}
                                    style={{
                                        cursor: "pointer",
                                        color: ratingValue <= (hover || rating) ? "#A0735E" : "#e4e5e9",
                                        fontSize: "24px",
                                        marginRight: "5px"
                                    }}
                                />
                            );
                        })}
                        <span className="page-book__rating-text"> Оцінка: {rating}/5</span>
                    </div>
                    <textarea
                        className="page-book__comment__input"
                        placeholder="Залишити відгук про книгу..."
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                    />
                    <button className="page-book__comment__send-main" onClick={handleAddComment}>
                        Надіслати коментар
                    </button>
                </div>
                {comments.map(c => (
                    <Comment key={c.id} comment={c} onReplySubmit={handleReplySubmit} onDelete={handleDeleteComment} onUpdate={handleUpdateComment} />
                ))}
            </div>
        </div>
    );
}

export default BookPage;