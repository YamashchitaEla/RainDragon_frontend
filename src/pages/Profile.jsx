import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import BookCard from "./BookCard";
import '../styles/components/_profile.css'; // Створіть цей файл для стилів

function Profile() {
    const { id } = useParams(); // ID профілю, який ми переглядаємо
    const navigate = useNavigate();

    const [user, setUser] = useState(null);
    const [watchList, setWatchList] = useState([]);

    // Отримання даних поточного користувача з токена
    const token = localStorage.getItem("token");
    let currentUser = null;
    if (token) {
        try {
            currentUser = jwtDecode(token);
        } catch (e) {
            console.error("Помилка декодування токена");
        }
    }

    const isOwner = currentUser && String(currentUser.userId) === String(id);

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
        const fetchProfileData = async () => {
            try {
                // 1. Завантаження даних користувача
                const userRes = await requestWithRefresh(`http://localhost:5000/api/users/${id}`, {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${localStorage.getItem("token")}`,
                    },
                });
                const userData = await userRes.json();
                if (userRes.ok) setUser(userData.user);

                // 2. Завантаження списку книг (тільки якщо власник)
                if (isOwner) {
                    const listRes = await requestWithRefresh(`http://localhost:5000/api/watchlist/user/${id}`, {
                        method: "GET",
                        headers: {
                            "Authorization": `Bearer ${localStorage.getItem("token")}`,
                        },
                    });
                    const listData = await listRes.json();
                    if (listRes.ok) setWatchList(listData.watchlist || []);
                }
            } catch (err) {
                console.error("Помилка завантаження профілю:", err);
            }
        };

        fetchProfileData();
    }, [id, isOwner]);

    const [editMode, setEditMode] = useState(false);
    const [newNickname, setNewNickname] = useState("");
    const [newAbout, setNewAbout] = useState("");
    const [selectedFile, setSelectedFile] = useState(null);
    const [avatarUrl, setAvatarUrl] = useState(null);

    useEffect(() => {
        if (user) {
            setNewNickname(user.nickname || "");
            setNewAbout(user.about || "");
            setAvatarUrl(user.avatar);
        }
    }, [user, editMode]);

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setSelectedFile(file);
            setAvatarUrl(URL.createObjectURL(file)); // Тимчасове прев'ю
        }
    };

    const handleSave = async () => {
        try {
            const formData = new FormData();
            formData.append("nickname", newNickname);
            formData.append("about", newAbout);
            if (selectedFile) {
                formData.append("avatar", selectedFile);
            }
            const response = await requestWithRefresh(`http://localhost:5000/api/user/update/${id}`, {
                method: "PUT",
                body: formData,
            });

            if (response.ok) {
                alert("Профіль оновлено!");
                const updatedData = await response.json();
                setUser(updatedData.user);
                setEditMode(false);
                setSelectedFile(null);
            }
        } catch (err) {
            console.error("Помилка оновлення профілю:", err);
        }
    };

    if (!user) return <div className="error">Користувача не знайдено</div>;

    // Фільтрація книг за статусами
    const filterByStatus = (status) => watchList.filter(item => item.status === status);

    const categories = [
        { id: 'В процесі', label: 'В процесі', icon: 'fa-book-open' },
        { id: 'Заплановано', label: 'Заплановано', icon: 'fa-calendar-check' },
        { id: 'Прочитано', label: 'Прочитано', icon: 'fa-check-double' }
    ];

    const handleLogout = async () => {
        if (!window.confirm("Ви впевнені, що хочете вийти?")) return;

        try {
            // Викликаємо бекенд, щоб видалити HttpOnly куку
            await fetch("http://localhost:5000/api/logout", {
                method: "POST",
                credentials: "include", // ОБОВ'ЯЗКОВО для роботи з куками
            });
        } catch (err) {
            console.error("Помилка при виході на сервері:", err);
        } finally {
            // У будь-якому випадку чистимо локальні дані
            localStorage.removeItem("token");
            navigate("/");
            window.location.reload();
        }
    };

    return (
        <div className="profile-page">
            <div className="profile-header">
                <div className="profile-header__avatar-container">
                    <div className="avatar-wrapper">
                        <img
                            src={avatarUrl || "/default-avatar.png"}
                            alt="Аватар"
                            className="profile-header__avatar"
                        />
                        {editMode && (
                            <label className="avatar-upload-label">
                                <i className="fas fa-camera"></i>
                                <input type="file" onChange={handleFileChange} hidden accept="image/*" />
                            </label>
                        )}
                    </div>
                </div>

                <div className="profile-header__info">
                    {editMode ? (
                        <div className="profile-edit-fields">
                            <input
                                type="text"
                                className="edit-nickname-input"
                                value={newNickname}
                                onChange={(e) => setNewNickname(e.target.value)}
                                placeholder="Нікнейм"
                            />
                            <textarea
                                className="profile-header__textarea"
                                value={newAbout}
                                onChange={(e) => setNewAbout(e.target.value)}
                                placeholder="Розкажіть про себе..."
                            />
                            <div className="profile-header__edit-actions">
                                <button onClick={handleSave} className="profile-header__save-btn">Зберегти</button>
                                <button onClick={() => setEditMode(false)} className="profile-header__cancel-btn">Скасувати</button>
                            </div>
                        </div>
                    ) : (
                        <>
                            <h2 className="profile-header__nickname">
                                {user.nickname}
                                {user.admin && <span className="admin-badge" title="Адміністратор"><i className="fas fa-shield-halved"></i></span>}
                            </h2>
                            <p className="profile-header__about">{user.about || "Інформація відсутня"}</p>
                        </>
                    )}
                </div>

                {isOwner && !editMode && (
                    <div className="page-profile__controls">
                        <button className="page-profile__control-btn page-profile__control-btn--edit" onClick={() => setEditMode(true)}>
                            <i className="fas fa-edit"></i>
                        </button>
                        <button className="page-profile__control-btn page-profile__control-btn--exit" onClick={handleLogout} title="Вийти з акаунту">
                            <i className="fas fa-sign-out-alt"></i>
                        </button>
                    </div>
                )}
            </div>

            {isOwner ? (
                <div className="profile-content">
                    <h3 className="profile-content__title">Мій список новел</h3>

                    {watchList.length > 0 ? (
                        categories.map(cat => {
                            const books = filterByStatus(cat.id);
                            if (books.length === 0) return null; // Не показуємо порожні категорії

                            return (
                                <div key={cat.id} className="profile-category">
                                    <h4 className="profile-category__name">
                                        <i className={`fas ${cat.icon}`}></i> {cat.label} ({books.length})
                                    </h4>
                                    <div className="profile-content__list">
                                        {books.map(book => (
                                            <BookCard
                                                key={book.id}
                                                preview={book.preview}
                                                ukrainian_name={book.ukrainian_name}
                                                author={book.author.map(a => a.full_name).join(", ")}
                                                id={book.id}
                                            />
                                        ))}
                                    </div>
                                </div>
                            );
                        })
                    ) : (
                        <p className="profile-content__empty">Ваш список новел порожній.</p>
                    )}
                </div>
            ) : (
                <div className="profile-content__private">
                    <p><i className="fas fa-lock"></i> Списки книг доступні лише власнику профілю.</p>
                </div>
            )}
        </div>
    );
}

// Допоміжний компонент для категорій списку


export default Profile;