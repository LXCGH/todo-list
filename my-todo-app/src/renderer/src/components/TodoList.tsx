import { useState } from 'react'
import './TodoList.css'

interface Todo {
    id: string
    text: string
    completed: boolean
}

export default function TodoList() {
    const [todos, setTodos] = useState<Todo[]>([])
    const [inputValue, setInputValue] = useState('')

    const handleAddTodo = (e: React.FormEvent) => {
        e.preventDefault()
        if (!inputValue.trim()) return
        const newTodo: Todo = {
            id: Date.now().toString(),
            text: inputValue.trim(),
            completed: false
        }
        setTodos([newTodo, ...todos])
        setInputValue('')
    }

    const toggleTodo = (id: string) => {
        setTodos(
            todos.map((todo) =>
                todo.id === id ? { ...todo, completed: !todo.completed } : todo
            )
        )
    }

    const deleteTodo = (id: string) => {
        setTodos(todos.filter((todo) => todo.id !== id))
    }

    return (
        <div className="todo-container">
            <h1 className="todo-title">星辰待办</h1>

            <form onSubmit={handleAddTodo} className="todo-form">
                <input
                    type="text"
                    className="todo-input"
                    placeholder="产生一颗新星辰..."
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                />
                <button type="submit" className="todo-add">
                    添加
                </button>
            </form>

            <ul className="todo-list">
                {todos.length === 0 ? (
                    <div className="todo-empty">宇宙空空如也...</div>
                ) : (
                    todos.map((todo) => (
                        <li key={todo.id} className={`todo-item ${todo.completed ? 'completed' : ''}`}>
                            <div
                                className="todo-checkbox"
                                onClick={() => toggleTodo(todo.id)}
                            >
                                {todo.completed && <span className="checkmark">✔</span>}
                            </div>
                            <span className="todo-text" onClick={() => toggleTodo(todo.id)}>
                                {todo.text}
                            </span>
                            <button className="todo-delete" onClick={() => deleteTodo(todo.id)}>
                                ✕
                            </button>
                        </li>
                    ))
                )}
            </ul>
        </div>
    )
}
