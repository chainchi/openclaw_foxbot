import { useState, useEffect, useRef, useCallback } from 'react';
import './App.css';
import { subscribeToAgentData, sendChatMessage, refreshUsage } from './services/agentDataService';

// We will build these components in the next step
import AgentStatus from './components/AgentStatus';
import ActivityFeed from './components/ActivityFeed';
import AgentChatWindow from './components/AgentChatWindow';

function App() {
  const [connectionStatus, setConnectionStatus] = useState('Connecting...');
  const [agents, setAgents] = useState([]);
  const [activities, setActivities] = useState([]);
  const [chats, setChats] = useState([]);
  const [stats, setStats] = useState({ cpu: 0, ram: '0GB', tasks: 0 });

  const [zaiUsage, setZaiUsage] = useState({ local: null, remote: null });
  const [leftWidth, setLeftWidth] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [mockMode, setMockMode] = useState(false);
  const [openWindows, setOpenWindows] = useState([]);
  const [focusedWindow, setFocusedWindow] = useState(null);
  const [activityFeedOpen, setActivityFeedOpen] = useState(false);
  const [windowLayouts, setWindowLayouts] = useState({}); // { [agentId]: { x, y, w, h } }
  const [thinkingAgents, setThinkingAgents] = useState({}); // { [agentId]: boolean }
  const [routingAgents, setRoutingAgents] = useState({}); // { [agentId]: boolean }
  const [lastUsageUpdate, setLastUsageUpdate] = useState({ local: null, remote: null });
  
  const handleOpenChat = useCallback((agentId) => {
    setOpenWindows(prev => {
      if (!prev.includes(agentId)) {
        // Initial layout for new window
        const index = prev.length;
        const cols = 3;
        const rowIdx = Math.floor(index / cols);
        const colIdx = index % cols;
        const winW = 340;
        const winH = 480;
        setWindowLayouts(prevL => ({
          ...prevL,
          [agentId]: { 
            x: 30 + (colIdx * (winW + 20)), 
            y: 30 + (rowIdx * (winH + 40)), 
            w: winW, 
            h: winH 
          }
        }));
        return [...prev, agentId];
      }
      return prev;
    });
    setFocusedWindow(agentId);
  }, []);

  const handleAutoArrange = () => {
    const total = openWindows.length;
    if (total === 0) return;
    
    // Get actual workspace container dimensions
    const workspaceElement = document.querySelector('.workspace-area');
    const availWidth = workspaceElement?.clientWidth || (window.innerWidth - 450);
    const availHeight = workspaceElement?.clientHeight || (window.innerHeight - 120);
    
    // Determine the best grid (favor columns to make windows "chubby"/wide)
    let cols = 1;
    if (total > 1) cols = 2;
    if (total > 4) cols = 3;
    if (total > 9) cols = 4;
    
    const rows = Math.ceil(total / cols);
    
    const gap = 15;
    const margin = 20;
    
    // Calculate the perfect size to fill the available space exactly
    const winW = Math.floor((availWidth - (margin * 2) - (gap * (cols - 1))) / cols);
    const winH = Math.floor((availHeight - (margin * 2) - (gap * (rows - 1))) / rows);
    
    const newLayouts = { ...windowLayouts };
    openWindows.forEach((id, index) => {
      const r = Math.floor(index / cols);
      const c = index % cols;
      newLayouts[id] = {
        x: margin + (c * (winW + gap)),
        y: margin + (r * (winH + gap)),
        w: winW,
        h: winH
      };
    });
    setWindowLayouts(newLayouts);
  };
  
  const containerRef = useRef(null);

  const handleMouseMove = useCallback((e) => {
    if (!isDragging || !containerRef.current) return;
    const containerRect = containerRef.current.getBoundingClientRect();
    const newWidth = ((e.clientX - containerRect.left) / containerRect.width) * 100;
    if (newWidth > 15 && newWidth < 85) {
      setLeftWidth(newWidth);
    }
  }, [isDragging]);

  const handleMouseUp = useCallback(() => setIsDragging(false), []);

  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'col-resize';
    } else {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    }
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);



  useEffect(() => {
    // Reset data when switching modes to start fresh
    setAgents([]);
    setActivities([]);
    setChats([]);
    setZaiUsage({ local: null, remote: null });

    // Subscribe to the unified data service with the mockMode flag
    const unsubscribe = subscribeToAgentData((data) => {
      if (data.type === 'STATUS') {
        setConnectionStatus(data.payload.status);
      } else if (data.type === 'AGENTS_UPDATE') {
        setAgents(prev => {
          const dict = {};
          for (const a of prev) dict[a.id] = a;
          for (const a of data.payload) {
             dict[a.id] = a;
          }
          return Object.values(dict);
        });
      } else if (data.type === 'DYNAMIC_AGENT_DISCOVERY') {
        setAgents((prev) => {
          const exists = prev.find(a => a.id === data.payload.id);
          if (exists) {
            return prev.map(a => a.id === data.payload.id ? { ...a, name: data.payload.name } : a);
          }
          return [...prev, data.payload];
        });
      } else if (data.type === 'NEW_ACTIVITY') {
        const payload = data.payload || {};
        const senderId = (payload.agentId || '').toLowerCase().trim();
        
        // Hard suppression for traffic sniffer logs in sidebar
        if (senderId === 'traffic sniffer') return;

        const msg = (payload.message || '').toLowerCase();
        const sessionKey = payload.sessionKey || '';
        
        // Target extraction from sessionKey (e.g., agent:macbot:main -> macbot)
        const sessionParts = sessionKey.split(':');
        const targetId = sessionParts[1] || '';
        
        // Refactored Detection: Only @mention is kept as the trigger patterns. 
        const mentionMatch = msg.match(/@([\w-]+)/);
        const targetMention = mentionMatch ? mentionMatch[1] : null;
        
        if (targetMention || targetId || payload.target || payload.destination) {
          if (senderId && senderId !== 'system' && senderId !== 'traffic sniffer') {
            setRoutingAgents(prev => ({ ...prev, [senderId]: targetMention || targetId || true }));
            setTimeout(() => {
              setRoutingAgents(prev => ({ ...prev, [senderId]: false }));
            }, 5000);
          }
        }

        setActivities((prev) => [payload, ...prev].slice(0, 100));
      } else if (data.type === 'CHAT_MESSAGE') {
        const payload = data.payload || {};
        const agentId = (payload.agentId || '').toLowerCase().trim();
        
        // Process chat logic for all agents, including system agents
        if (agentId === 'traffic sniffer') return;

        const text = (payload.text || '').toLowerCase();
        const sessionKey = (payload.sessionKey || '').toLowerCase();
        
        const sessionParts = sessionKey.split(':');
        const targetId = sessionParts[1] || '';
        
        // Refactored Detection: Only @mention is kept as the trigger patterns per USER request. 
        const chatMentionMatch = text.match(/@([\w-]+)/);
        const chatTargetMention = chatMentionMatch ? chatMentionMatch[1] : null;

        if (chatTargetMention || payload.target || payload.destination) {
           setRoutingAgents(prev => ({ ...prev, [agentId]: chatTargetMention || true }));
           setTimeout(() => {
             setRoutingAgents(prev => ({ ...prev, [agentId]: false }));
           }, 5000);
        }

        if (!data.payload.isStreaming) {
           setThinkingAgents(prev => ({ ...prev, [agentId]: false }));
        }
        setChats((prev) => {
          const idx = prev.findIndex(c => c.id === data.payload.id);
          if (idx >= 0) {
            const newChats = [...prev];
            newChats[idx] = data.payload;
            return newChats;
          }
          
          // Deduplicate overlapping protocols: If an older message has the exact same text from the same agent, discard the duplicate
          // This prevents native 'event: chat' broadcasts from duplicating 'event: agent' streams.
          const isIdentical = prev.some(c => c.agentId === data.payload.agentId && c.text.trim() === data.payload.text.trim());
          if (isIdentical && data.payload.text.trim() !== '') {
             return prev;
          }
          
          return [...prev, data.payload].slice(-200);
        });
        setOpenWindows(prev => {
           if (!prev.includes(data.payload.agentId)) {
               return [...prev, data.payload.agentId];
           }
           return prev;
        });
        setFocusedWindow(data.payload.agentId);
      } else if (data.type === 'API_USAGE_UPDATE') {
        setZaiUsage((prev) => ({ ...prev, [data.payload.source]: data.payload.providers }));
        setLastUsageUpdate(prev => ({ ...prev, [data.payload.source]: new Date().toLocaleTimeString() }));
      } else if (data.type === 'STATS_UPDATE') {
        setStats(data.payload);
      }
    }, mockMode);

    return () => unsubscribe();
  }, [mockMode]);

  const isConnected = connectionStatus === 'Connected' || connectionStatus === 'Mock Data Active';

  return (
    <div className="app-container">
      <header className="app-header glass-panel animate-slide-up">
        <div className="header-brand">
          <div className="logo-icon">OC</div>
          <h1 className="header-title">OpenClaw Monitor</h1>
        </div>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
          {zaiUsage.local && (
            <div className="header-usage-metrics animate-fade-in" style={{ marginRight: '1rem' }}>
              <span className="mini-usage-label" style={{ marginRight: '4px', opacity: 0.6 }}>LOCAL USAGE:</span>
              {zaiUsage.local
                .filter(p => !p.displayName?.toLowerCase().includes('minimax'))
                .map((p, pIdx) => (
                  <div key={pIdx} style={{ display: 'flex', gap: '12px' }}>
                    {p.windows?.filter(win => !win.label?.toLowerCase().includes('monthly')).map((win, wIdx) => {
                      const labelText = (win.label?.toLowerCase().includes('5h') || win.label?.includes('5')) ? '5H' : win.label?.toLowerCase().includes('tok') ? 'TOK' : win.label;
                      return (
                        <div key={wIdx} className="mini-usage-pill" title={`${p.displayName}: ${win.label}`}>
                          <span className="mini-usage-label">{labelText}</span>
                          <div className="mini-usage-bar-wrapper">
                            <div 
                              className={`mini-usage-bar-fill ${win.usedPercent === 100 ? 'pulse-red' : ''}`}
                              style={{ width: `${win.usedPercent}%`, backgroundColor: win.usedPercent === 100 ? '#ef4444' : win.usedPercent > 75 ? '#f59e0b' : '#10b981' }}
                            ></div>
                          </div>
                          <span className={`mini-usage-percent ${win.usedPercent === 100 ? 'critical' : ''}`}>
                            {win.usedPercent.toFixed(0)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))}
            </div>
          )}

          <label className="bridge-toggle">
            <span className="bridge-label" style={{ marginRight: '10px', fontSize: '0.85rem', fontWeight: 600, color: mockMode ? '#f59e0b' : 'var(--text-muted)' }}>
              MOCK MODE
            </span>
            <input type="checkbox" checked={mockMode} onChange={() => setMockMode(!mockMode)} />
            <span className="slider round"></span>
          </label>
          
          <label className="bridge-toggle" style={{ marginLeft: '10px' }}>
            <span className="bridge-label" style={{ marginRight: '10px', fontSize: '0.85rem', fontWeight: 600, color: activityFeedOpen ? '#3b82f6' : 'var(--text-muted)' }}>
              ACTIVITY FEED
            </span>
            <input type="checkbox" checked={activityFeedOpen} onChange={() => setActivityFeedOpen(!activityFeedOpen)} />
            <span className="slider round" style={{ backgroundColor: activityFeedOpen ? '#3b82f6' : '#ccc' }}></span>
          </label>
        
          <button 
            className="header-action-btn primary" 
            onClick={handleAutoArrange}
            title="Auto-organize agent windows"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <line x1="3" y1="9" x2="21" y2="9" />
              <line x1="9" y1="21" x2="9" y2="9" />
            </svg>
            AUTO-ARRANGE
          </button>
        
          <div className={`header-status ${!isConnected ? 'offline' : ''}`}>
            <span className={`status-indicator ${!isConnected ? 'offline' : ''}`}></span>
            {connectionStatus}
          </div>
        </div>
      </header>

      <aside className="app-sidebar glass-panel animate-slide-up" style={{ animationDelay: '0.1s' }}>
        <h2 className="sidebar-section-title">Active Agents</h2>
        {agents.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Waiting for agents...</div>
        ) : (
          agents.map(agent => (
            <AgentStatus 
              key={agent.id} 
              agent={agent} 
              onOpenChat={handleOpenChat} 
              isRouting={routingAgents[agent.id]}
              isThinking={thinkingAgents[agent.id]}
            />
          ))
        )}


        {zaiUsage.remote !== null && (
          <div className="api-usage-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', marginTop: '1.5rem' }}>
              <div>
                <h2 className="sidebar-section-title" style={{ margin: 0, display: 'inline-block' }}>Cloud Usage</h2>
                {lastUsageUpdate.remote && (
                  <span style={{ fontSize: '9px', color: 'var(--text-muted)', marginLeft: '8px', fontWeight: 'normal' }}>Refreshed: {lastUsageUpdate.remote}</span>
                )}
              </div>
              <button className="icon-btn" onClick={refreshUsage} title="Refresh Usage">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M23 4v6h-6"></path><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>
              </button>
            </div>
            {zaiUsage.remote
              .filter(p => {
                const name = (p.displayName || p.provider || '').toLowerCase();
                return !name.includes('minimax');
              })
              .map((provider, pIdx) => (
              <div key={pIdx} className="api-usage-card animate-fade-in" style={{ animationDelay: `${0.6 + (pIdx * 0.1)}s`, marginBottom: '12px' }}>
                <span className="api-usage-title">{provider.displayName || provider.provider}</span>
                {provider.windows
                  ?.filter(win => !win.label?.toLowerCase().includes('monthly'))
                  .map((win, idx) => (
                  <div key={idx} className="usage-window-item" style={{ marginTop: idx > 0 ? '12px' : '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                      <span className="window-label">{win.label}</span>
                      <span className={`window-percent ${win.usedPercent === 100 ? 'critical' : ''}`}>{win.usedPercent.toFixed(1)}%</span>
                    </div>
                    <div className="api-progress-container" style={{ height: '6px', marginBottom: '3px' }}>
                      <div 
                        className={`api-progress-bar ${win.usedPercent === 100 ? 'pulse-red' : ''}`} 
                        style={{ width: `${win.usedPercent}%`, backgroundColor: win.usedPercent === 100 ? '#ef4444' : win.usedPercent > 75 ? '#f59e0b' : '#10b981' }}
                      ></div>
                    </div>
                    {win.resetAt && (
                      <span className="window-reset">Reset: {new Date(win.resetAt).toLocaleString([], { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}


      </aside>

      <main className="app-main animate-slide-up" style={{ animationDelay: '0.2s' }}>
        <div className="content-split" ref={containerRef} style={{ display: 'flex', height: '100%', gap: '0' }}>
          {activityFeedOpen && (
            <>
              <div style={{ width: `${leftWidth}%`, height: '100%', paddingRight: '12px' }}>
                <ActivityFeed 
                  activities={activities} 
                  agents={agents} 
                />
              </div>
              
              <div 
                className={`resizer ${isDragging ? 'dragging' : ''}`}
                onMouseDown={() => setIsDragging(true)}
              >
                <div className="resizer-handle"></div>
              </div>
            </>
          )}

          <div style={{ width: activityFeedOpen ? `${100 - leftWidth}%` : '100%', height: '100%', position: 'relative', overflow: 'hidden' }} className="workspace-area">
            {openWindows.length === 0 && (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                 Select "Chat" on an agent to open their window.
              </div>
            )}
            {openWindows.map((agentId, index) => {
              const agent = agents.find(a => a.id === agentId);
              const agentChats = chats.filter(c => c.agentId === agentId);
              const layout = windowLayouts[agentId] || { x: 50, y: 50, w: 340, h: 480 };
              
              return (
                 <AgentChatWindow 
                    key={agentId} 
                    agent={agent || { id: agentId, name: agentId }} 
                    chats={agentChats} 
                    isThinking={thinkingAgents[agentId]}
                    layout={layout}
                    onLayoutChange={(newLayout) => {
                       setWindowLayouts(prev => ({ ...prev, [agentId]: newLayout }));
                    }}
                    onSendMessage={(id, text) => {
                       setThinkingAgents(prev => ({ ...prev, [id]: true }));
                       sendChatMessage(id, text);
                       setChats(prev => [...prev, {
                          id: 'ui_' + Date.now(),
                          timestamp: new Date().toLocaleTimeString(),
                          agentId: id,
                          sender: 'user',
                          text: text
                       }].slice(-200));
                    }}
                    onClose={() => setOpenWindows(prev => prev.filter(id => id !== agentId))}
                    onFocus={() => setFocusedWindow(agentId)}
                    zIndex={focusedWindow === agentId ? 100 : 10 + index}
                 />
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
