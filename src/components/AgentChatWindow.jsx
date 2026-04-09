import { useState, useEffect, useRef, useCallback } from 'react';
import './AgentChatWindow.css';

function AgentChatWindow({ agent, chats, onClose, layout, zIndex, onFocus, onLayoutChange, onSendMessage, isThinking }) {
  const feedRef = useRef(null);
  
  const [pos, setPos] = useState({ x: layout.x, y: layout.y });
  const [size, setSize] = useState({ w: layout.w, h: layout.h });
  
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  
  const dragStartRef = useRef({ x: 0, y: 0, startX: 0, startY: 0 });
  const resizeStartRef = useRef({ x: 0, y: 0, startW: 0, startH: 0 });

  // Sync internal state with external layout changes (e.g. Auto-Arrange)
  useEffect(() => {
    setPos({ x: layout.x, y: layout.y });
    setSize({ w: layout.w, h: layout.h });
  }, [layout.x, layout.y, layout.w, layout.h]);

  useEffect(() => {
    if (feedRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = feedRef.current;
      const isAtBottom = scrollHeight - scrollTop - clientHeight < 150;
      const lastMessage = chats[chats.length - 1];
      const sentByUser = lastMessage?.sender === 'user';
      
      // Auto-scroll if:
      // 1. We are already at the bottom
      // 2. The user just sent a message (force scroll)
      // 3. The agent is currently thinking/streaming and we were already at the bottom
      if (isAtBottom || sentByUser || (isThinking && isAtBottom) || chats.length === 1) {
        feedRef.current.scrollTop = feedRef.current.scrollHeight;
      }
    }
  }, [chats, isThinking]);

  const handlePointerDownDrag = (e) => {
    onFocus();
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startX: pos.x,
      startY: pos.y
    };
    e.target.setPointerCapture(e.pointerId);
  };

  const handlePointerMoveDrag = (e) => {
    if (!isDragging) return;
    const deltaX = e.clientX - dragStartRef.current.x;
    const deltaY = e.clientY - dragStartRef.current.y;
    const newPos = {
      x: Math.max(0, dragStartRef.current.startX + deltaX),
      y: Math.max(0, dragStartRef.current.startY + deltaY)
    };
    setPos(newPos);
  };

  const handlePointerUpDrag = (e) => {
    setIsDragging(false);
    e.target.releasePointerCapture(e.pointerId);
    onLayoutChange({ ...pos, w: size.w, h: size.h });
  };

  const handlePointerDownResize = (e) => {
    e.stopPropagation();
    onFocus();
    setIsResizing(true);
    resizeStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startW: size.w,
      startH: size.h
    };
    e.target.setPointerCapture(e.pointerId);
  };

  const handlePointerMoveResize = (e) => {
    if (!isResizing) return;
    const deltaX = e.clientX - resizeStartRef.current.x;
    const deltaY = e.clientY - resizeStartRef.current.y;
    const newSize = {
      w: Math.max(250, resizeStartRef.current.startW + deltaX),
      h: Math.max(300, resizeStartRef.current.startH + deltaY)
    };
    setSize(newSize);
  };

  const handlePointerUpResize = (e) => {
    setIsResizing(false);
    e.target.releasePointerCapture(e.pointerId);
    onLayoutChange({ ...pos, w: size.w, h: size.h });
  };

  const displayName = agent?.name || 'Unknown Agent';
  
  return (
    <div 
      className="agent-chat-window glass-panel animate-fade-in"
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        width: `${size.w}px`,
        height: `${size.h}px`,
        position: 'absolute',
        zIndex: zIndex
      }}
      onPointerDownCapture={onFocus}
    >
      <div 
        className="agent-window-header"
        onPointerDown={handlePointerDownDrag}
        onPointerMove={handlePointerMoveDrag}
        onPointerUp={handlePointerUpDrag}
        onPointerCancel={handlePointerUpDrag}
      >
        <div className="agent-window-title">
          <span className="agent-window-indicator"></span>
          {displayName}
        </div>
        <button className="agent-window-close" onClick={onClose} onPointerDown={e => e.stopPropagation()}>×</button>
      </div>
      
      <div className="agent-window-content" ref={feedRef}>
        {chats.length === 0 ? (
          <div className="empty-state">No messages yet...</div>
        ) : (
          chats.map((chat, index) => {
            const isUser = chat.sender === 'user';
            const chatSenderName = isUser ? 'USER' : displayName;
            return (
              <div key={chat.id || index} className={`chat-message animate-fade-in ${isUser ? 'chat-user' : 'chat-agent'}`}>
                <div className="chat-meta">
                  <span className="chat-time">{chat.timestamp}</span>
                  <span className="chat-sender">{chatSenderName}</span>
                </div>
                <div className="chat-bubble">
                  {chat.text}
                </div>
              </div>
            );
          })
        )}
        {isThinking && (
          <div className="typing-indicator animate-fade-in">
            <div className="typing-dot"></div>
            <div className="typing-dot"></div>
            <div className="typing-dot"></div>
          </div>
        )}
      </div>
      
      <div 
        className="agent-window-resizer"
        onPointerDown={handlePointerDownResize}
        onPointerMove={handlePointerMoveResize}
        onPointerUp={handlePointerUpResize}
        onPointerCancel={handlePointerUpResize}
      ></div>

      <div className="agent-window-input-area" onPointerDown={e => e.stopPropagation()}>
        <form className="chat-input-form" onSubmit={(e) => {
          e.preventDefault();
          const text = e.target.elements.chatInput.value;
          if (text.trim()) {
            onSendMessage && onSendMessage(agent.id, text);
            e.target.reset();
          }
        }}>
          <input 
            name="chatInput"
            className="chat-input" 
            placeholder="Type @agent to bridge..." 
            autoComplete="off"
          />
          <button type="submit" className="chat-send-btn">
             ➤
          </button>
        </form>
      </div>
    </div>
  );
}

export default AgentChatWindow;
