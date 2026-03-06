import { useState } from 'react'
import Background from './components/Background'
import TodoList from './components/TodoList'
import PhotoWall from './components/PhotoWall'
import './App.css'

function App() {
  const [activeTab, setActiveTab] = useState<'todo' | 'photo'>('photo')

  return (
    <>
      <Background />
      <div className="nav-container">
        <div
          className={`nav-item ${activeTab === 'todo' ? 'active' : ''}`}
          onClick={() => setActiveTab('todo')}
        >
          星辰待办
        </div>
        <div
          className={`nav-item ${activeTab === 'photo' ? 'active' : ''}`}
          onClick={() => setActiveTab('photo')}
        >
          3D 照片墙
        </div>
      </div>

      {activeTab === 'todo' && <TodoList />}
      {activeTab === 'photo' && <PhotoWall />}
    </>
  )
}

export default App
