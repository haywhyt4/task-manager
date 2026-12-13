
import React, { useState, useEffect } from "react";
import { logout } from "../utils/auth";
import TaskCard from "./TaskCard";
const API_URL = "https://task-manager-api-en4z.onrender.com";

function TaskList({ filter, setFilter, setToast }) {
    const [tasks, setTasks] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");
    const [inputText, setInputText] = useState("");
    const [searchTerm, setSearchTerm] = useState("");
    const [priority, setPriority] = useState("Medium");
    const [status, setStatus] = useState("To Do");
    const [editingTaskId, setEditingTaskId] = useState(null);
    const [editText, setEditText] = useState("");
    const [dueDate, setDueDate] = useState("");
    const [editDueDate, setEditDueDate] = useState("");
    const [editPriority, setEditPriority] = useState("Medium");
    const [editStatus, setEditStatus] = useState("To Do");
    const today = new Date().toLocaleDateString("en-CA");

    function handleAuthError(response) {
        if (response.status === 401 || response.status === 403) {
            logout();
            return true;
        }

        return false;
    }
    function isOverdue(task) {
        return (
            task.dueDate &&
            task.dueDate < today &&
            !task.completed
        );
    }
    // Load tasks when the component opens
    useEffect(() => {
        fetchTasks();
    }, []);
    // Load tasks from the backend
    async function fetchTasks() {
        setIsLoading(true);
        setError("");

        try {
            const token = sessionStorage.getItem("token");
            const response = await fetch(`${API_URL}/tasks`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });
            if (handleAuthError(response)) return;
            if (!response.ok) {
                throw new Error("Failed to load tasks");
            }

            const data = await response.json();

            setTasks(
                data.map(task => ({
                    ...task,
                    dueDate: task.due_date
                        ? task.due_date.slice(0, 10)
                        : ""
                }))
            );

        } catch (error) {
            console.error("Error fetching tasks:", error);
            setError("Unable to load tasks. Please try again.");

            setToast({
                message: "Unable to load tasks. Please try again.",
                type: "error"
            });
        } finally {
            setIsLoading(false);
        }
    }

    // Filter tasks
    const filteredTasks = tasks.filter(task => {
        if (filter === "Today") {
            return task.dueDate === today;
        }

        if (filter === "Pending") {
            return !task.completed;
        }

        if (filter === "Completed") {
            return task.completed;
        }

        return true;
    });

    // Search and sort tasks by priority
    const searchedTasks = filteredTasks
        .filter(task =>
            task.text.toLowerCase().includes(searchTerm.toLowerCase())
        )
        .sort((a, b) => {
            const priorityOrder = {
                High: 1,
                Medium: 2,
                Low: 3
            };

            return (
                (priorityOrder[a.priority] || 2) -
                (priorityOrder[b.priority] || 2)
            );
        });

    // Group tasks by status
    const todoTasks = searchedTasks.filter(
        task => (task.status || "To Do") === "To Do"
    );

    const inProgressTasks = searchedTasks.filter(
        task => task.status === "In Progress"
    );

    const completedStatusTasks = searchedTasks.filter(
        task => task.status === "Completed"
    );

    // Task statistics
    const totalTasks = tasks.length;
    const pendingTasks = tasks.filter(task => !task.completed).length;
    const completedTasks = tasks.filter(task => task.completed).length;

    // Handle new task input
    function handleChange(event) {
        setInputText(event.target.value);
    }


    // Add a new task
    async function addTask() {
        if (inputText.trim() === "") {
            setToast({
                message: "Please enter a task before adding.",
                type: "warning"
            });
            return;
        }

        try {
            const token = sessionStorage.getItem("token");

            const response = await fetch(`${API_URL}/tasks`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    text: inputText.trim(),
                    due_date: dueDate || null,
                    priority: priority,
                    status: status
                })
            });

            if (handleAuthError(response)) return;

            if (!response.ok) {
                throw new Error("Failed to create task");
            }

            const newTask = await response.json();

            setTasks(prevTasks => [
                ...prevTasks,
                {
                    ...newTask,
                    dueDate: newTask.due_date
                        ? newTask.due_date.slice(0, 10)
                        : ""
                }
            ]);

            setToast({
                message: "Task created successfully!",
                type: "success"
            });

            setInputText("");
            setDueDate("");
            setPriority("Medium");
            setStatus("To Do");

        } catch (error) {
            console.error("Error adding task:", error);
            setToast({
                message: "Unable to create task. Please try again.",
                type: "error"
            });
        }
    }

    // Mark task as completed or pending
    async function toggleTask(id) {
        const token = sessionStorage.getItem("token");
        const task = tasks.find(task => task.id === id);

        if (!task) return;
        try {
            const response = await fetch(`${API_URL}/tasks/${id}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    text: task.text,
                    completed: !task.completed,
                    due_date: task.dueDate || null
                })

            });
            if (handleAuthError(response)) return;
            if (!response.ok) {
                throw new Error("Failed to update task");
            }
            const updatedTask = await response.json();
            setTasks(prevTasks =>
                prevTasks.map(task =>
                    task.id === id
                        ? {
                            ...updatedTask,
                            dueDate: updatedTask.due_date
                                ? updatedTask.due_date.slice(0, 10)
                                : ""
                        }
                        : task
                )
            );

            setToast({
                message: "Task status updated successfully!",
                type: "success"
            });

        } catch (error) {
            console.error("Error updating task:", error);

            setToast({
                message: "Failed to update task. Please try again.",
                type: "error"
            });
        }
    }

    // Delete a task
    async function deleteTask(id) {
        try {
            const token = sessionStorage.getItem("token");
            const response = await fetch(`${API_URL}/tasks/${id}`, {
                method: "DELETE",
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });
            if (handleAuthError(response)) return;
            if (!response.ok) {
                throw new Error("Failed to delete task");
            }
            setTasks(prevTasks =>
                prevTasks.filter(task => task.id !== id)
            );
            setToast({
                message: "Task deleted successfully!",
                type: "success"
            });

        } catch (error) {
            console.error("Error deleting task:", error);

            setToast({
                message: "Unable to delete task. Please try again.",
                type: "error"
            });
        }
    }

    // Start editing a task
    function startEditing(task) {
        setEditingTaskId(task.id);
        setEditText(task.text);
        setEditDueDate(task.dueDate || "");
        setEditPriority(task.priority || "Medium");
        setEditStatus(task.status || (task.completed ? "Completed" : "To Do"));
    }

    // Save edited task
    async function saveEdit(id) {
        const task = tasks.find(task => task.id === id);

        if (!task) return;
        if (editText.trim() === "") {
            setToast({
                message: "Task description cannot be empty.",
                type: "warning"
            });
            return;
        }

        try {
            const token = sessionStorage.getItem("token");
            const response = await fetch(`${API_URL}/tasks/${id}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    text: editText.trim(),
                    completed: task.completed,
                    due_date: editDueDate || null,
                    priority: editPriority,
                    status: editStatus
                })
            });
            if (handleAuthError(response)) return;
            if (!response.ok) {
                throw new Error("Failed to save edited task");
            }
            const updatedTask = await response.json();

            setTasks(prevTasks => {
                return prevTasks.map(task => {
                    if (task.id === id) {
                        return {
                            ...updatedTask,
                            dueDate: updatedTask.due_date
                                ? updatedTask.due_date.slice(0, 10)
                                : ""
                        };
                    }

                    return task;
                });
            });

            setEditingTaskId(null);
            setEditText("");
            setEditDueDate("");

            setToast({
                message: "Task updated successfully!",
                type: "success"
            });

        } catch (error) {
            console.error("Error saving edited task:", error);

            setToast({
                message: "Unable to save changes. Please try again.",
                type: "error"
            });
        }
    }

    // Cancel editing
    function cancelEdit() {
        setEditingTaskId(null);
        setEditText("");
        setEditDueDate("");
    }

    return (
        <div className="task-list">
            <h2>My Tasks</h2>


            {/* Task Statistics */}
            <div className="task-stats">

                <div className="stat-card total-card">
                    <div className="stat-icon">📋</div>
                    <div>
                        <p>Total Tasks</p>
                        <h3>{totalTasks}</h3>
                    </div>
                </div>

                <div className="stat-card pending-card">
                    <div className="stat-icon">⏳</div>
                    <div>
                        <p>Pending Tasks</p>
                        <h3>{pendingTasks}</h3>
                    </div>
                </div>

                <div className="stat-card completed-card">
                    <div className="stat-icon">✓</div>
                    <div>
                        <p>Completed Tasks</p>
                        <h3>{completedTasks}</h3>
                    </div>
                </div>

            </div>

            {/* Search Tasks */}
            <div className="task-search">
                <input
                    type="text"
                    placeholder="Search your tasks..."
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                />
            </div>

            {/* Filter Buttons */}
            <div className="filter-buttons">
                <button
                    className={filter === "All" ? "active" : ""}
                    onClick={() => setFilter("All")}
                >
                    All Tasks
                </button>

                <button
                    className={filter === "Pending" ? "active" : ""}
                    onClick={() => setFilter("Pending")}
                >
                    Pending
                </button>

                <button
                    className={filter === "Completed" ? "active" : ""}
                    onClick={() => setFilter("Completed")}
                >
                    Completed
                </button>
            </div>

            {/* Add New Task */}
            <div className="task-input">
                <input
                    type="text"
                    placeholder="Enter a new task..."
                    value={inputText}
                    onChange={handleChange}
                />

                <input
                    type="date"
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                />

                <select
                    value={priority}
                    onChange={(event) => setPriority(event.target.value)}
                >
                    <option value="High">High Priority</option>
                    <option value="Medium">Medium Priority</option>
                    <option value="Low">Low Priority</option>
                </select>

                <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                >
                    <option value="To Do">To Do</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                </select>

                <button onClick={addTask}>
                    Add Task
                </button>
            </div>

            {/* Display Tasks */}
            {isLoading ? (
                <p>Loading tasks...</p>
            ) : error ? (
                <p className="error-message">{error}</p>
            ) : (
                <div className="task-board">

                    {/* To Do Column */}
                    <div className="task-column">
                        <h3>To Do ({todoTasks.length})</h3>

                        {todoTasks.map(task => (
                            <TaskCard
                                key={task.id}
                                task={task}
                                isEditing={editingTaskId === task.id}
                                editText={editText}
                                setEditText={setEditText}
                                editDueDate={editDueDate}
                                setEditDueDate={setEditDueDate}
                                editPriority={editPriority}
                                setEditPriority={setEditPriority}
                                editStatus={editStatus}
                                setEditStatus={setEditStatus}
                                onToggle={toggleTask}
                                onEdit={startEditing}
                                onSave={saveEdit}
                                onCancel={cancelEdit}
                                onDelete={deleteTask}
                                overdue={isOverdue(task)}
                            />
                        ))}
                    </div>

                    {/* In Progress Column */}
                    <div className="task-column">
                        <h3>In Progress ({inProgressTasks.length})</h3>

                        {inProgressTasks.map(task => (
                            <TaskCard
                                key={task.id}
                                task={task}
                                isEditing={editingTaskId === task.id}
                                editText={editText}
                                setEditText={setEditText}
                                editDueDate={editDueDate}
                                setEditDueDate={setEditDueDate}
                                editPriority={editPriority}
                                setEditPriority={setEditPriority}
                                editStatus={editStatus}
                                setEditStatus={setEditStatus}
                                onToggle={toggleTask}
                                onEdit={startEditing}
                                onSave={saveEdit}
                                onCancel={cancelEdit}
                                onDelete={deleteTask}
                                overdue={isOverdue(task)}
                            />
                        ))}
                    </div>

                    {/* Completed Column */}
                    <div className="task-column">
                        <h3>Completed ({completedStatusTasks.length})</h3>

                        {completedStatusTasks.map(task => (
                            <TaskCard
                                key={task.id}
                                task={task}
                                isEditing={editingTaskId === task.id}
                                editText={editText}
                                setEditText={setEditText}
                                editDueDate={editDueDate}
                                setEditDueDate={setEditDueDate}
                                editPriority={editPriority}
                                setEditPriority={setEditPriority}
                                editStatus={editStatus}
                                setEditStatus={setEditStatus}
                                onToggle={toggleTask}
                                onEdit={startEditing}
                                onSave={saveEdit}
                                onCancel={cancelEdit}
                                onDelete={deleteTask}
                                overdue={isOverdue(task)}
                            />
                        ))}
                    </div>

                </div>
            )}
        </div >
    );
}

export default TaskList;
