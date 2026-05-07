import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import '../styles/components/_create-writer.css';

function CreateWriter() {
    const { id } = useParams(); // Якщо id є, то ми в режимі редагування
    const navigate = useNavigate();
    const location = useLocation();
    
    // Визначаємо режим на основі наявності ID або переданого стану
    const isEditMode = id || location.state?.mode === "edit";

    const [formData, setFormData] = useState({
        full_name: "",
        birthday: ""
    });
    const [loading, setLoading] = useState(false);

    // --- Логіка оновлення токена (ваша стандартна обгортка) ---
    let isRefreshing = false;
    let refreshSubscribers = [];

    const subscribeTokenRefresh = (cb) => {
        refreshSubscribers.push(cb);
    };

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
                    "Authorization": `Bearer ${token || localStorage.getItem("token")}`,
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
                    } else {
                        throw new Error("Refresh failed");
                    }
                } catch (err) {
                    isRefreshing = false;
                    localStorage.removeItem("token");
                    navigate("/login");
                    return res;
                }
            }

            return new Promise((resolve) => {
                subscribeTokenRefresh((token) => {
                    resolve(makeRequest(token));
                });
            });
        }
        return res;
    };

    // --- Завантаження даних автора при редагуванні ---
    useEffect(() => {
        // Перевірка на адміна
        const token = localStorage.getItem("token");
        if (token) {
            const decoded = jwtDecode(token);
            if (!decoded.admin) {
                alert("Доступ заборонено");
                navigate("/");
            }
        } else {
            navigate("/login");
        }

        if (id) {
            const fetchAuthor = async () => {
                try {
                    const res = await requestWithRefresh(`http://localhost:5000/api/writer/${id}`);
                    if (res.ok) {
                        const data = await res.json();
                        const writer = data.writer;
                        setFormData({
                            full_name: writer.full_name,
                            birthday: writer.birthday
                        });
                    }
                } catch (err) {
                    console.error("Помилка при завантаженні автора:", err);
                }
            };
            fetchAuthor();
        }
    }, [id]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        const url = isEditMode 
            ? `http://localhost:5000/api/writer/update/${id}` 
            : `http://localhost:5000/api/writer/create`;
        
        const method = isEditMode ? "PUT" : "POST";

        try {
            const res = await requestWithRefresh(url, {
                method: method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formData)
            });

            if (res.ok) {
                const data = await res.json();
                alert(isEditMode ? "Профіль оновлено!" : "Автора створено!");
                // Переходимо на сторінку автора (нового або відредагованого)
                navigate(`/author/${id || data.writer.id}`);
            } else {
                const error = await res.json();
                alert(`Помилка: ${error.message}`);
            }
        } catch (err) {
            console.error("Помилка відправки форми:", err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="upload-writer">
            <h2 className="upload-writer__title">
                {isEditMode ? "Редагувати автора" : "Додати нового автора"}
            </h2>
            
            <form className="upload-writer__form" onSubmit={handleSubmit}>
                <div className="upload-writer__field">
                    <label>Повне ім'я:</label>
                    <input
                        type="text"
                        required
                        value={formData.full_name}
                        onChange={(e) => setFormData({...formData, full_name: e.target.value})}
                        placeholder="Наприклад: Мосян Тонсю"
                    />
                </div>

                <div className="upload-writer__field">
                    <label>Дата народження:</label>
                    <input
                        type="date"
                        value={formData.birthday}
                        onChange={(e) => setFormData({...formData, birthday: e.target.value})}
                    />
                </div>

                <div className="upload-writer__actions">
                    <button type="submit" disabled={loading} className="upload-writer__submit-btn">
                        {loading ? "Зберігаємо..." : (isEditMode ? "Зберегти зміни" : "Створити")}
                    </button>
                </div>
            </form>
        </div>
    );
}

export default CreateWriter;