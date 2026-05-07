// Logo import from public
import '../styles/components/_start.css';
import { useNavigate } from "react-router-dom";

function StartPage() {
    // Hook for go to other page
    // When click - arrow function with 0 params that call navigate
    const navigate = useNavigate();

    return (
        <div className="start-page">
            <div className="background"></div>
            <img id="logo-login" src={"/logo.PNG"}></img>
            <div className="buttons">
                <button className="button-start" 
                onClick={() => navigate("/login", { state: { mode: "login" } })}>Увійти</button>
                <button className="button-start"
                onClick={() => navigate("/login", { state: { mode: "register" } })}>Зареєструватися</button>
            </div>
        </div>
    );
}

export default StartPage;