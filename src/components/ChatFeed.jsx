import { useEffect, useRef } from 'react';
import './ChatFeed.css';

function ChatFeed({ chats, agents }) {
  const feedRef = useRef(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [chats]);

  const getAgentName = (agentId) => {
    if (!agents || agents.length === 0) return agentId;
    const agent = agents.find(a => a.id === agentId);
    return agent ? agent.name : agentId;
  };

  return (
    <div className="chat-feed-container glass-panel">
      <div className="feed-header">
        <div className="feed-title">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
          </svg>
          Live Chat Monitor
        </div>
      </div>
      
      <div className="chat-content" ref={feedRef}>
        {chats.length === 0 ? (
          <div className="empty-state">No active conversations...</div>
        ) : (
          chats.map((chat, index) => {
            const isUser = chat.sender === 'user';
            const displayName = chat.agentName || getAgentName(chat.agentId);
            return (
              <div key={chat.id || index} className={`chat-message animate-fade-in ${isUser ? 'chat-user' : 'chat-agent'}`}>
                <div className="chat-meta">
                  <span className="chat-time">{chat.timestamp}</span>
                  <span className="chat-sender">{isUser ? 'USER' : displayName}</span>
                </div>
                <div className="chat-bubble">
                  {chat.text}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default ChatFeed;
