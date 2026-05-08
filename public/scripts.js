let socket = null
let my_name = ""

const messages_input = document.getElementById("messages_input")
const send_btn = document.getElementById("send_btn")
const messages = document.getElementById("messages")
const name_input = document.getElementById("name_input")
const chat_screen = document.getElementById("chat_screen")
const chat_header = document.getElementById("chat_header")
const current_user = document.getElementById("current_user")
const chat_body = document.getElementById("chat_body")
const sidebar = document.getElementById("sidebar")
const online_count = document.getElementById("online_count")
const online_list = document.getElementById("online_list")
const chat_main = document.getElementById("chat_main")
const input_row = document.getElementById("input_row")
const login_screen = document.getElementById("login_screen")
const login_btn = document.getElementById("login_btn")
const register_screen = document.getElementById("register_screen")
const reg_username = document.getElementById("reg_username")
const reg_password = document.getElementById("reg_password")
const reg_error = document.getElementById("reg_error")
const reg_subnit_btn = document.getElementById("reg_subnit_btn")
const go_to_login_btn = document.getElementById("go_to_login_btn")
const go_to_register_btn = document.getElementById("go_to_register_btn")
const login_username = document.getElementById("login_username")
const login_password = document.getElementById("login_password")
const login_error = document.getElementById("login_error")
const log_out_btn = document.getElementById("log_out_btn")

const AVAILABLE_REACTIONS = ["🤣", "👎", "👍", "💩", "🙁"]


function log_out() {
    if (socket) {
        socket.disconnect()
        socket = null
    }
    localStorage.removeItem("token")
    localStorage.removeItem("user_name")
    my_name = ""
    current_user.textContent = ''
    messages.innerHTML = ""
    chat_screen.classList.add("hidden")
    login_screen.classList.remove("hidden")
    login_username.value = ""
    login_password.value = ""
    hide_login_error()
    login_username.focus()
}

async function login() {
    const user_name = login_username.value.trim()
    const password = login_password.value.trim()

    if (user_name === "" || password === "") {
        show_reg_error("пожалуйста заполните все поля")
        return
    }

    const responce = await fetch("/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ user_name, password})
    })

    const data = await responce.json()

    if (!data.ok) {
        show_login_error(data.error)
        return
    }

    localStorage.setItem("user_name", data.user_name)
    localStorage.setItem("token", data.token)
    my_name = data.user_name
    connect_socket(data.token)
}

function connect_socket(token) {
    socket = io({
        auth: {token}
    })

    socket.on("connect", () => {
        current_user.textContent = my_name
        login_screen.classList.add("hidden")
        chat_screen.classList.remove("hidden")
        messages_input.focus()
    })

    socket.on("connect_error", (err) => {
        show_login_error(err.message)
        log_out()
    })

    socket.on("online users", (users) => {
    online_count.textContent = users.length
    online_list.innerHTML = ""

    users.forEach(name => {
        const li = document.createElement("li")
        li.textContent = name
        if (name == my_name) {
            li.classList.add("me")
        }
        online_list.appendChild(li)
    })
    })

    socket.on("chat message", (message_data) => {
        render_message(message_data)
        messages.scrolltop = messages.scrollHeight
    })

    socket.on ("chat history", (history) => {
        messages.innerHTML = ""
        history.forEach(message_data => {
            render_message(message_data)
        })
       messages.scrollTop = messages.scrollHeight
    
    })

    socket.on ("reaction update", ({message_id, reactions}) => {
        const message_element = messages.querySelector(`li[data-message-id="${message_id}"]`)
        if (!message_element) return
        const reaction_box = message_element.querySelector(".reaction-box")
        render_reactions(reaction_box, message_id, reactions)
    })

}

function render_reactions(container, message_id, reactions) {
    container.innerHTML = ""
    for (const emoji in reactions) {
        const users = reactions[emoji]
        if (users.length === 0) continue
        const chip = document.createElement("button")
        chip.textContent = `${emoji} ${users.length}`
        if (users.includes(my_name)) chip.classList.add("my-reaction")
        chip.title = users.join(", ")
        chip.addEventListener("click", () => {
            socket.emit("toggle reaction", {message_id, emoji})
        })
        container.appendChild(chip)
    }
}

function render_message(message_data) {
    const item = document.createElement("li")
    item.dataset.messageId = message_data.id

    const is_mine = message_data.sender_id === socket.id || message_data.user === my_name
    item.classList.add (is_mine ? "my-messages" : "other-message")

    const text = document.createElement("div")
    text.textContent = message_data.user + ": " + message_data.text
    item.appendChild(text)

    const add_reaction_btn = document.createElement("button")
    add_reaction_btn.textContent = "👍+"
    add_reaction_btn.classList.add("add-reaction-btn")
    add_reaction_btn.addEventListener("click", () => toggle_picker(item, message_data.id))
    item.appendChild(add_reaction_btn)

    const reaction_box = document.createElement("div")
    reaction_box.classList.add("reaction-box")
    item.appendChild(reaction_box)

    render_reactions(reaction_box, message_data.id, message_data.reactions || {})
    messages.appendChild(item)
    
}

function toggle_picker(message_element, message_id) {
    const existing = message_element.querySelector(".emoji-picker")
    if (existing) {
        existing.remove()
        return
    }
    const picker = document.createElement("div")
    picker.classList.add("emoji-picker")
    AVAILABLE_REACTIONS.forEach(emoji => {
        const btn = document.createElement("button")
        btn.textContent = emoji
        btn.addEventListener("click", () => {
            socket.emit("toggle reaction", {message_id, emoji})
            picker.remove()
        })
        picker.appendChild(btn)
    })
    message_element.appendChild(picker)
}

function send_message() {
    const text  = messages_input.value.trim()
    const user_name = my_name

    if (text === "" || !socket) return 
    socket.emit("chat message",{text: text})
    messages_input.value = ""

}

send_btn.addEventListener("click", () => {
    send_message()
})

messages_input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        send_message()
    }
})

login_btn.addEventListener("click", login)
login_btn.addEventListener("keydown", (event) => {
    if (event.key === "Enter") login()
})

go_to_register_btn.addEventListener("click", () => {
    register_screen.classList.remove("hidden")
    login_screen.classList.add("hidden")
    chat_screen.classList.add("hidden")
})

go_to_login_btn.addEventListener("click", () => {
    login_screen.classList.remove("hidden")
    register_screen.classList.add("hidden")
    chat_screen.classList.add("hidden")
})

function show_reg_error(message) {
    reg_error.textContent = message
    reg_error.classList.remove("hidden")
}

function hide_reg_error() {
    reg_error.textContent = ""
    reg_error.classList.add("hidden")
}

function show_login_error(message) {
    login_error.textContent = message
    login_error.classList.remove("hidden")
}

function hide_login_error() {
    login_error.textContent = ""
    login_error.classList.add("hidden")
}

async function register() {
    hide_reg_error()
    const user_name = reg_username.value.trim()
    const password = reg_password.value.trim()

    if (user_name === "" || password === "") {
        show_reg_error("пожалуйста заполните все поля")
        return
    }

    const responce = await fetch("/register", {
        method: "POST",
        headers: {"content-type" : "application/json"},
        body: JSON.stringify({user_name, password})
    })

    const data = await responce.json()
    if (!data.ok) {
        show_reg_error(data.error)
        return
    }

    register_screen.classList.add("hidden")
    login_screen.classList.remove("hidden")
    login_username.value = user_name
    login_password.focus()
}

reg_subnit_btn.addEventListener("click", register)

reg_username.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        reg_password.focus()
    }
})

reg_password.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        register()
    }
})

log_out_btn.addEventListener("click", log_out)

const saved_token = localStorage.getItem("token")
const saved_username = localStorage.getItem("user_name")
if (saved_token && saved_username) {
    my_name = saved_username
    connect_socket(saved_token)
}