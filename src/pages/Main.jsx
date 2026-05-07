import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import BookCard from "./BookCard";
import '../styles/components/_main.css';
import '@fortawesome/fontawesome-free/css/all.min.css';

function MainPage() {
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

    const [books, setBooks] = useState([]);
    useEffect(() => {
        const fetchBooks = async () => {
            try {
                const res = await requestWithRefresh("http://localhost:5000/api/books_top", {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${localStorage.getItem("token")}`
                    }
                });
                const data = await res.json();
                if (res.ok) {
                    setBooks(data.topBooks || []);
                } else {
                    console.error("Сервер повернув помилку:", data.message);
                }
            } catch (err) {
                console.error("Помилка завантаження книг:", err);
            }
        };

        fetchBooks(); // не забудь викликати функцію
    }, []); // порожній масив => виконається один раз при монтуванні // порожній масив залежностей означає, що ефект виконається лише один раз при монтуванні компонента    

    const navigate = useNavigate();

    return (
        <div className="main-page">
            <div className="welcome-banner">
                <div className="gradient"></div>
                <div className="welcome-text">
                    <h1 id="welcome-title">Ласкаво просимо до RainDragon!</h1>
                    <p className="welcome-subtitle">Кожна новела — як портал у інший світ та неймовірні пригоди. Від героїв, що підкорюють вершини, до тих, що знаходять сенс у дружбі та коханні — тут є все, що змушує повертатися за новими розділами.</p>
                    <p className="welcome-subtitle">Зберігай, відкривай, досліджуй — нехай дракон веде твій шлях крізь ці незабутні світи.</p>
                </div>
                <img id="dragon" src={"/dragon.png"} loading="lazy" alt="Дракон" ></img>
            </div>
            <h1 className="news-title">Останні новинки</h1>
            <div className="news-section">
                {books.map(book => (
                    <BookCard
                        let key={book.id}
                        preview={book.preview}
                        ukrainian_name={book.ukrainian_name}
                        author={book.author.map(a => a.full_name).join(", ")}
                        id={book.id}
                    />
                ))}
            </div>
        </div>
    );
}

export default MainPage;