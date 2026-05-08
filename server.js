require("dotenv").config()

const jwt = require("jsonwebtoken")
const express = require("express")
const http = require("http")
const { Server } = require("socket.io")
const { text } = require("stream/consumers")
const fs = require("fs/promises")
const bcrypt = require("bcryptjs")
const {randomUUID} = require("crypto")
const { error } = require("console")

const app = express()
const server = http.createServer(app)
const io = new Server(server)

app.use(express.static("public"))
app.use(express.json())
app.post("/register", async (req, res) => {
    const {user_name, password} = req.body

    if (!user_name || !password) {
        return res.status(400).json({
            ok: false,
            error: "Ник и пароль обязательны"
        })
    }
    const clean_username = user_name.trim()
    const clean_password = password.trim()

    if (clean_password === "" || clean_username === "") {
        return res.status(400).json({
            ok: false,
            error: "Ник и пароль не должны быть пустыми"
        })
    }
    if (clean_password.length < 4 ) {
        return res.status(400).json({
            ok: false,
            error: "пароль должен быть не короче 4 символов"
        })
    }

    const users = await read_users()
    const already_exists = users.find(u => u.user_name === clean_username)
    if (already_exists) {
        return res.status(409).json({
            ok: false,
            error: "ник уже занят"
        })
    }

    const password_hash = await bcrypt.hash(clean_password,10)
    const new_user = {
        id: randomUUID(),
        user_name: clean_username,
        password_hash
    }
    users.push(new_user)
    await write_users(users)

    res.json({ok: true, message: "аккаунт создан"})

})

max_messages = 100

async function read_messages() {
    try {
        const data = await fs.readFile("messages.json", "utf-8")
        return JSON.parse(data)
    }
    catch (error) {
        if (error.code === "ENOENT") return []
        throw error
    }
}

async function write_messages(messages) {
    await fs.writeFile("messages.json", JSON.stringify(messages, null, 4))
}

app.post("/login", async (req,res) => {
    const { user_name, password } = req.body
    if (!user_name || !password) {
        return res.status(400).json({
            ok: false,
            error: "ник и пароль обязательны"
        })
    }

    const clean_username = user_name.trim()
    const clean_password = password.trim()

    const users = await read_users()
    const user = users.find(u => u.user_name === clean_username)

    if (!user) {
        return res.status(401).json({
            ok: false,
            error: "неверный ник или пароль"
        })
    }

    const password_matches = await bcrypt.compare(clean_password, user.password_hash)
    if (!password_matches) {
        return res.status(401).json({
            ok: false,
            error: "неверный ник или пароль"
        })
    }

    const token = jwt.sign (
        { user_id: user.id, user_name: user.user_name },
        process.env.JWT_SECRET,
        { expiresIn: "24h"}
    )

    res.json({ok: true,token, user_name: user.user_name})
})

const online_users = new Map()

async function read_users() {
    const data = await fs.readFile("users.json", "utf-8")
    return JSON.parse(data)
    
}

async function write_users(users) {
    await fs.writeFile("users.json", JSON.stringify(users, null, 4))

}

io.use((socket, next) => {
    const token = socket.handshake.auth.token
    if (!token) {
        return next(new Error ("токен не предоставлен"))
    }
    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET)
        socket.data.user_id = payload.user_id
        socket.data.user_name = payload.user_name
        next()
    } catch (error) {
        return next(new Error("неверный токен"))
    }
})

io.on("connection", async (socket) => {
    const user_name = socket.data.user_name
    console.log(`пользователь подключился: ${user_name}`)
    const history = await read_messages()
    socket.emit("chat history", history)
    
    online_users.set(socket.id, user_name)
    io.emit("user joined", user_name)
    io.emit("online users", Array.from(online_users.values()))

    socket.on("chat message", async (message_data) => {
    
        const full_message_data = {
            id: randomUUID(),
            user: user_name,
            text: message_data.text,
            sender_id: socket.id,
            time: new Date().toLocaleTimeString("ru-RU", {
                hour: "2-digit",
                minute: "2-digit"
            }),
            reactions: {},
        }


        io.emit("chat message", full_message_data)
        const history = await read_messages()
        history.push({
            id: full_message_data.id,
            user: full_message_data.user,
            text: full_message_data.text,
            time: full_message_data.time,
            reactions: full_message_data.reactions,
        })
        if (history.length > max_messages) {
            history.splice(0, history.length - max_messages)
        }
        await write_messages(history)
    })

    socket.on("toggle reaction", async ({message_id, emoji}) => {
        const history = await read_messages() 
        const message = history.find(m => m.id === message_id)
        if (!message) return
        if (!message.reactions) message.reactions = {}
        if (!message.reactions[emoji]) message.reactions[emoji] = []

        const users = message.reactions[emoji]
        const index = users.indexOf(user_name)
        if (index === -1) {
            users.push(user_name)
        }
        else {
            users.splice(index, 1)
            if (users.length === 0) {
                delete message.reactions[emoji]
            }
        }
        await write_messages(history)
        io.emit("reaction update", {message_id, reactions: message.reactions})
    })

    socket.on("disconnect", () => {
            online_users.delete(socket.id)
            io.emit("user left", user_name)
            io.emit("online users", Array.from(online_users.values()))
            console.log(`${user_name} вышел из чата`)
        })
})
    

server.listen(3000, () => {
    console.log("сервер запущен: http://localhost:3000")
})
