import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import WriterCard from "./WriterCard";
import '../styles/components/_writers.css'; 
import '@fortawesome/fontawesome-free/css/all.min.css';

function WritersPage() {
    const navigate = useNavigate();
    const [allWriters, setAllWriters] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const writersPerPage = 10;

    // --- Логіка токенів ---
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

    const token = localStorage.getItem("token");
    const currentUser = token ? jwtDecode(token) : { admin: false };
    const isAdmin = currentUser.admin === true;

    // Завантаження авторів
    useEffect(() => {
        const fetchWriters = async () => {
            try {
                const res = await requestWithRefresh("http://localhost:5000/api/writers");
                const data = await res.json();
                if (res.ok) {
                    setAllWriters(data.writers || []);
                }
            } catch (err) {
                console.error("Помилка завантаження авторів:", err);
            }
        };
        fetchWriters();
    }, []);

    // Фільтрація
    const filteredWriters = useMemo(() => {
        return allWriters.filter(writer =>
            writer.full_name.toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [searchTerm, allWriters]);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm]);

    // Пагінація
    const totalPages = Math.ceil(filteredWriters.length / writersPerPage);

    const currentWriters = useMemo(() => {
        const lastIndex = currentPage * writersPerPage;
        const firstIndex = lastIndex - writersPerPage;
        return filteredWriters.slice(firstIndex, lastIndex);
    }, [currentPage, filteredWriters]);

    const handlePageChange = (pageNumber) => {
        setCurrentPage(pageNumber);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    return (
        <div className="writers-page"> 
            <header className="writers-header">
                <h1 className="writers-title">Автори</h1>

                <div className="writer-search-container">
                    <i className="fas fa-search writer-search-icon"></i>
                    <input
                        type="text"
                        className="writer-search-input"
                        placeholder="Пошук за ім'ям автора..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </header>

            <div className="writers-grid"> 
                {currentWriters.length > 0 ? (
                    currentWriters.map(writer => (
                        <WriterCard
                            key={writer.id}
                            id={writer.id}
                            full_name={writer.full_name}
                            birthday={writer.birthday || "Не вказано"}
                        />
                    ))
                ) : (
                    <div className="writer-no-results">
                        <p>Авторів за таким запитом не знайдено.</p>
                    </div>
                )}
            </div>

            {totalPages > 1 && (
                <div className="writer-pagination">
                    <button 
                        disabled={currentPage === 1} 
                        onClick={() => handlePageChange(currentPage - 1)} 
                        className="writer-page-btn"
                    >
                        <i className="fas fa-chevron-left"></i>
                    </button>

                    {[...Array(totalPages)].map((_, index) => (
                        <button
                            key={index + 1}
                            onClick={() => handlePageChange(index + 1)}
                            className={`writer-page-btn ${currentPage === index + 1 ? 'active' : ''}`}
                        >
                            {index + 1}
                        </button>
                    ))}

                    <button 
                        disabled={currentPage === totalPages} 
                        onClick={() => handlePageChange(currentPage + 1)} 
                        className="writer-page-btn"
                    >
                        <i className="fas fa-chevron-right"></i>
                    </button>
                </div>
            )}

            {isAdmin && (
                <button
                    className="page-writers__btn--add"
                    onClick={() => navigate(`/upload/writer/`, { state: { mode: "create" } })}
                    title="Додати автора"
                >
                    +
                </button>
            )}
        </div>
    );
}

export default WritersPage;