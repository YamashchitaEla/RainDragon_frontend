import Layout from "./components/Layout";
import StartPage from "./pages/Start.jsx"
import LoginPage from "./pages/Login.jsx";
import MainPage from "./pages/Main.jsx";
import BooksPage from "./pages/Books.jsx";
import BookPage from "./pages/BookPage.jsx"
import Book from "./pages/Book.jsx"
import CreateBookPage from "./pages/CreateBookPage.jsx";
import Profile from "./pages/Profile.jsx";
import Writer from "./pages/Writer.jsx";
import CreateWriter from "./pages/CreateWriter.jsx";
import WritersPage from "./pages/Writers.jsx";
import { Routes, Route } from "react-router-dom";

// children - це те, що буде всередині Layout, hideFooter - це пропс для того, щоб приховати Footer на певних сторінках (наприклад, на стартовій та логіні)
function App() {
    return (
        <Routes>
            <Route path="/" element={ <Layout hideHeader={true} hideFooter={true}> <StartPage /></Layout>}></Route>
            <Route path="/login" element={<Layout hideHeader={true} hideFooter={true}> <LoginPage/> </Layout>}></Route>
            <Route path="/main" element={<Layout> <MainPage /> </Layout>}></Route>
            <Route path="/books" element={<Layout> <BooksPage /> </Layout>}></Route>
            <Route path="/writers" element={<Layout> <WritersPage /> </Layout>}></Route>
            <Route path="/book/:id" element={<Layout> <BookPage /> </Layout>} />
            <Route path="/book/reading/:id" element={<Layout> <Book /> </Layout>} />
            <Route path="/upload/book/:id" element={<Layout> <CreateBookPage /> </Layout>} />
            <Route path="/upload/book" element={<Layout> <CreateBookPage /> </Layout>} />
            <Route path="/profile/:id" element={<Layout> <Profile /> </Layout>} />
            <Route path="/author/:id" element={<Layout> <Writer /> </Layout>} />
            <Route path="/upload/writer/:id" element={<Layout> <CreateWriter /> </Layout>} />
            <Route path="/upload/writer" element={<Layout> <CreateWriter /> </Layout>} />
        </Routes>
    )
}

export default App
