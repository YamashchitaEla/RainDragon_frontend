import { useState } from "react";
import { jwtDecode } from "jwt-decode"; // Імпортуємо бібліотеку
import { useNavigate } from "react-router-dom";
import "../styles/components/_comment.css";

function Comment({ comment, onReplySubmit, onDelete, onUpdate }) {
    const [isReplying, setIsReplying] = useState(false);
    const [replyText, setReplyText] = useState("");

    // Стан для редагування
    const [isEditing, setIsEditing] = useState(false);
    const [editText, setEditText] = useState(comment.text);

    // Стан для рейтингу 
    const [rating, setRating] = useState(0);
    const [hover, setHover] = useState(0);

    const navigate = useNavigate();

    // 1. Отримуємо дані користувача з токена
    const token = localStorage.getItem("token");
    let currentUser = null;

    if (token) {
        try {
            currentUser = jwtDecode(token);
        } catch (error) {
            console.error("Invalid token");
        }
    }

    // 2. Перевірка прав: власник або адмін
    const canDelete = currentUser && (
        currentUser.userId === comment.author_id ||
        currentUser.admin === true
    );
    const handleDelete = () => {
        if (window.confirm("Ви впевнені, що хочете видалити цей коментар?")) {
            onDelete(comment.id);
        }
    }

    const isOwner = currentUser && String(currentUser.userId) === String(comment.author_id);
    const canEdit = isOwner;
    const handleUpdate = () => {
        if (editText.trim() && editText !== comment.text) {
            onUpdate(comment.id, editText);
        }
        setIsEditing(false);
    };

    const handleReply = () => {
        if (replyText.trim()) {
            onReplySubmit(comment.id, replyText, rating);
            setReplyText("");
            setRating(0);
            setIsReplying(false);
        }
    };

    const handleCancel = () => {
        setReplyText("");
        setIsReplying(false);
    }

    const renderStars = (rate) => {
        if (!rate || rate === 0) return null; // Якщо оцінки немає, нічого не малюємо

        return (
            <div className="comment__rating">
                {[...Array(5)].map((_, index) => (
                    <i
                        key={index}
                        className={`${index < rate ? "fas" : "far"} fa-star`}
                        style={{ color: "#A0735E", fontSize: "14px", marginRight: "2px" }}
                    />
                ))}
            </div>
        );
    };

    return (
        <div className="comment-container">
            <div className="comment">
                <div className="comment__side">
                    <img src={comment.avatar || "/default-avatar.png"} alt={comment.nickname} className="comment__avatar" onClick={() => navigate(`/profile/${comment.author_id}`)} />
                </div>
                <div className="comment__content">
                    <div className="comment__header">
                        <span className="comment__nickname">{comment.nickname}</span>
                        {renderStars(comment.rate)}
                        {canEdit && (
                            <button
                                className="comment__edit-btn"
                                onClick={() => setIsEditing(!isEditing)}>
                                <i className="fa-solid fa-pen"></i>
                            </button>
                        )}
                        {canDelete && (
                            <button
                                className="comment__delete-btn"
                                onClick={handleDelete}
                                title="Видалити коментар">
                                <i className="fa-solid fa-trash"></i>
                            </button>
                        )}
                    </div>

                    {isEditing ? (
                        <div className="comment__edit-wrapper">
                            <textarea
                                className="comment__input"
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                            />
                            <div className="comment__input-actions">
                                <button className="btn-send" onClick={handleUpdate}>Зберегти</button>
                                <button className="btn-cancel" onClick={() => setIsEditing(false)}>Скасувати</button>
                            </div>
                        </div>
                    ) : (
                        <p className="comment__text">{comment.text}</p>
                    )}

                    <button className="comment__reply-btn" onClick={() => setIsReplying(!isReplying)}>
                        <i className="fa-solid fa-reply"></i> Відповісти
                    </button>

                    {isReplying && (
                        <div className="comment__reply-input-wrapper">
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
                                className="comment__input"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                            />
                            <div className="comment__input-actions">
                                <button className="btn-send" onClick={handleReply}>Відправити</button>
                                <button className="btn-cancel" onClick={handleCancel}>Скасувати</button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {comment.replies && comment.replies.length > 0 && (
                <div className="comment__replies">
                    {comment.replies.map(r => (
                        <Comment key={r.id} comment={r} onReplySubmit={onReplySubmit} onDelete={onDelete} onUpdate={onUpdate} />
                    ))}
                </div>
            )}
        </div>
    );
}

export default Comment; 