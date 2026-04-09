import './AgentStatus.css';

function AgentStatus({ agent, onOpenChat, isRouting, isThinking }) {
  const statusStr = agent?.status || 'Active';
  const isOnline = statusStr.toLowerCase() === 'active';

  return (
    <div className={`agent-card glass-panel ${isRouting ? 'routing-active' : ''} ${isThinking ? 'thinking-active' : ''}`} style={{ padding: '8px 10px' }}>
      {/* Top Row: Name and Mini Chat */}
      <div className="agent-primary-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
        <div className="agent-id-block" style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, minWidth: 0 }}>
          <span className={`status-indicator ${isThinking ? 'thinking' : !isOnline ? 'offline' : ''}`}></span>
          <h3 className="agent-name" style={{ margin: 0, padding: 0, fontSize: '12px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{agent.name}</h3>
        </div>
        <button className="mini-chat-btn" onClick={() => onOpenChat && onOpenChat(agent.id)}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
          Chat
        </button>
      </div>

      {/* Info Column: Routing and Model */}
      <div className="agent-details-column" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          <div className={`routing-status-tag ${isRouting ? 'active' : 'idle'}`}>
            <div className="radar-ping"></div>
            <span className="intercept-label">
              {isRouting ? `SIGNAL: → @${typeof isRouting === 'string' ? isRouting : 'target'}` : 'SIGNAL: IDLE'}
            </span>
          </div>
          
          {isThinking && (
            <div className="thinking-status-tag">
              <div className="thinking-ping"></div>
              <span className="intercept-label">WORKING...</span>
            </div>
          )}
        </div>
        <span className="agent-model" style={{ width: 'fit-content', fontSize: '9px' }}>{agent.model}</span>
      </div>
    </div>
  );
}

export default AgentStatus;
