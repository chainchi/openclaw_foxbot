import { useEffect, useRef } from 'react';
import './ActivityFeed.css';

function ActivityFeed({ activities, agents }) {
  const feedRef = useRef(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = 0;
    }
  }, [activities]);

  const getAgentName = (agentId) => {
    if (!agents || agents.length === 0) return agentId;
    const agent = agents.find(a => a.id === agentId);
    return agent ? agent.name : agentId;
  };

  return (
    <div className="activity-feed-container glass-panel">
      <div className="feed-header">
        <div className="feed-title">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="4 17 10 11 4 5"></polyline>
            <line x1="12" y1="19" x2="20" y2="19"></line>
          </svg>
          Live Activity Feed
        </div>
        <div className="feed-actions">
          <span className="dot dot-red"></span>
          <span className="dot dot-yellow"></span>
          <span className="dot dot-green"></span>
        </div>
      </div>
      
      <div className="feed-content" ref={feedRef}>
        {activities.length === 0 ? (
          <div className="empty-state">Waiting for agent activity...</div>
        ) : (
          activities.map((activity, index) => (
            <div key={activity.id || index} className="activity-line animate-fade-in">
              <span className="activity-time">[{activity.timestamp}]</span>
              {activity.agentId && <span className="activity-agent">{activity.agentName || getAgentName(activity.agentId)}:</span>}
              <span className="activity-msg" dangerouslySetInnerHTML={{
                __html: activity.message.replace(/`([^`]+)`/g, '<span class="code-highlight">$1</span>')
              }}></span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default ActivityFeed;
