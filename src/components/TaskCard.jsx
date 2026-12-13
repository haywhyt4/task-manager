
import React from "react";

function TaskCard({
    task,
    isEditing,
    editText,
    setEditText,
    editDueDate,
    setEditDueDate,
    editPriority,
    setEditPriority,
    editStatus,
    setEditStatus,
    onToggle,
    onEdit,
    onSave,
    onCancel,
    onDelete,
    overdue
}) {
    return (
        <div className="task-item">

            <input
                type="checkbox"
                className="task-checkbox"
                checked={task.completed}
                onChange={() => onToggle(task.id)}
            />

            {isEditing ? (
                <div className="task-edit-form">
                    <input
                        type="text"
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                    />

                    <input
                        type="date"
                        value={editDueDate}
                        onChange={(e) => setEditDueDate(e.target.value)}
                    />

                    <select
                        value={editPriority}
                        onChange={(e) => setEditPriority(e.target.value)}
                    >
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                    </select>

                    <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value)}
                    >
                        <option value="To Do">To Do</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                    </select>

                    <button onClick={() => onSave(task.id)}>Save</button>
                    <button onClick={onCancel}>Cancel</button>
                </div>
            ) : (
                <div className="task-details">
                    <p className={task.completed ? "completed" : ""}>
                        {task.text}
                    </p>

                    <span className={`priority-badge ${(task.priority || "Medium").toLowerCase()}`}>
                        {task.priority || "Medium"}
                    </span>

                    <span className={`status-badge ${(task.status || "To Do").toLowerCase().replace(" ", "-")}`}>
                        {task.status || "To Do"}
                    </span>

                    {task.dueDate && (
                        <p className={overdue ? "overdue" : ""}>
                            Due: {task.dueDate}
                            {overdue && " (Overdue)"}
                        </p>
                    )}

                    <button onClick={() => onEdit(task)}>Edit</button>
                    <button onClick={() => onDelete(task.id)}>Delete</button>
                </div>
            )}

        </div>
    );
}

export default TaskCard;
