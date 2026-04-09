let activeCallback = null;
const activeConnections = { local: null, remote: null };
const usageTrackers = { local: null, remote: null };
const latestSessionKeys = {}; // { [agentId]: sessionKey }

export function sendChatMessage(agentId, text) {
  const isRemote = agentId.startsWith('remote-');
  const targetWs = isRemote ? activeConnections.remote : activeConnections.local;
  const cleanId = agentId.replace('remote-', '');
  const sessionKey = latestSessionKeys[agentId] || `agent:${cleanId}:main`;

  if (activeCallback) {
    activeCallback({
      type: 'NEW_ACTIVITY',
      payload: {
        id: 'ui_send_log_' + Date.now(),
        timestamp: new Date().toLocaleTimeString(),
        message: `[UI] Sending message to <b>${agentId}</b> (session: ${sessionKey})`,
        agentId: 'system',
        agentName: 'UI Controller'
      }
    });
  }

  if (targetWs && targetWs.readyState === WebSocket.OPEN) {
    targetWs.send(JSON.stringify({
      type: 'req',
      id: 'ui_send_' + Date.now(),
      method: 'chat.send',
      params: {
        sessionKey,
        message: text,
        idempotencyKey: 'ui_' + Date.now() + Math.random().toString(36).substring(7)
      }
    }));
    return true;
  }
  
  // Handle Mock Mode responses if no real connection
  if (!targetWs) {
    setTimeout(() => {
     if (activeCallback) {
        activeCallback({
          type: 'CHAT_MESSAGE',
          payload: {
            id: 'mock_reply_' + Date.now(),
            timestamp: new Date().toLocaleTimeString(),
            agentId: agentId,
            agentName: agentId.includes('agent-1') ? 'OpenClaw Primary' : agentId,
            sender: 'agent',
            text: `[MOCK RESPONSE] I received your message: "${text}". How can I help further?`
          }
        });
     }
    }, 1500);
    return true;
  }

  return false;
}

export function refreshUsage() {
  ['local', 'remote'].forEach(key => {
    const ws = activeConnections[key];
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "req", id: "req_api_usage", method: "usage.status" }));
    }
  });
}

function extractChatText(rawMsg) {
  if (!rawMsg) return '';
  if (typeof rawMsg === 'string') return rawMsg;
  if (Array.isArray(rawMsg)) return rawMsg.map(extractChatText).filter(Boolean).join(' ');
  if (typeof rawMsg === 'object') {
    const inner = rawMsg.content || rawMsg.text || rawMsg.message;
    if (inner) return extractChatText(inner);
    try {
      return JSON.stringify(rawMsg);
    } catch {
      return '(object)';
    }
  }
  return String(rawMsg);
}

export function subscribeToAgentData(callback, forceMock = false) {
  activeCallback = callback;
  let isMock = false;
  let mockInterval = null;

  const startMockData = () => {
    isMock = true;
    callback({ type: 'STATUS', payload: { status: 'Mock Data Active' } });
    
    // Initial static mock data
    callback({
      type: 'AGENTS_UPDATE',
      payload: [
        { id: 'agent-1', name: 'OpenClaw Primary', model: 'Claude 3.5 Sonnet', status: 'Active', uptime: '2h 14m' },
        { id: 'agent-2', name: 'Background Researcher', model: 'GPT-4o', status: 'Idle', uptime: '45m' },
        { id: 'agent-3', name: 'Code Executor', model: 'Claude 3.5 Haiku', status: 'Active', uptime: '1h 10m' }
      ]
    });

    const logs = [
      "Running shell command: `npm run build`",
      "Analyzing layout constraints for responsive design",
      "Executing sub-agent for parallel task execution"
    ];

    mockInterval = setInterval(() => {
      const randomLog = logs[Math.floor(Math.random() * logs.length)];
      const randomAgent = Math.random() > 0.5 ? 'agent-1' : 'agent-2';
      callback({
        type: 'NEW_ACTIVITY',
        payload: {
          id: Date.now().toString(),
          timestamp: new Date().toLocaleTimeString(),
          message: randomLog,
          agentId: randomAgent
        }
      });

      if (Math.random() > 0.4) {
        const targetAgent = randomAgent === 'agent-1' ? 'agent-2' : 'agent-1';
        callback({
          type: 'CHAT_MESSAGE',
          payload: {
            id: Date.now().toString() + 'c',
            timestamp: new Date().toLocaleTimeString(),
            agentId: randomAgent,
            agentName: randomAgent === 'agent-1' ? 'OpenClaw Primary' : 'Background Researcher',
            sender: 'agent',
            text: Math.random() > 0.6 ? `@${targetAgent} Please help with the indexing task. 🤖` : "Running the background indexing task for you now.",
            sessionKey: `agent:${targetAgent}:main`
          }
        });
      }
    }, 2800);
  };

  if (forceMock) {
    startMockData();
    return () => clearInterval(mockInterval);
  }

  let expectedConnections = 0;
  let failedConnections = 0;

  const handleFailure = () => {
    failedConnections++;
    if (failedConnections >= expectedConnections) {
      callback({ type: 'STATUS', payload: { status: 'Disconnected' } });
    }
  };

  function createConnection(endpointPath, tokenStr) {
    let ws = null;
    let connectionTimeout = null;
    let usageInterval = null;
    
    try {
      callback({ type: 'STATUS', payload: { status: 'Connecting...' } });
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${protocol}//${window.location.host}${endpointPath}`);
      
      connectionTimeout = setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          console.log(`WebSocket timeout for ${endpointPath}. Falling back.`);
          ws.close();
          // onclose will be triggered and handleFailure will be called
        }
      }, 8000);

      ws.onopen = () => {
        clearTimeout(connectionTimeout);
        console.log(`Connected to ${endpointPath}!`);
        ws.send(JSON.stringify({
            type: "req",
            id: "connect_handshake",
            method: "connect",
            params: {
              minProtocol: 3,
              maxProtocol: 3,
              client: { id: "cli", version: "1.0", platform: "node", mode: "cli" },
              role: "operator",
              scopes: ["operator.admin", "operator.approvals", "operator.pairing", "operator.read", "operator.write"],
              caps: ["tool-events"],
              auth: { token: tokenStr }
            }
          }));

        clearInterval(usageInterval);
        usageInterval = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "req", id: "req_api_usage", method: "usage.status" }));
          }
        }, 300000); // Poll every 5 minutes to reduce unnecessary traffic
        setTimeout(() => {
           if (ws.readyState === WebSocket.OPEN) {
             ws.send(JSON.stringify({ type: "req", id: "req_api_usage", method: "usage.status" }));
           }
        }, 1500);

        callback({ type: 'STATUS', payload: { status: 'Connected' } });
      };

      ws.onmessage = (event) => {
        try {
          let data = {};
          let rawString = event.data;
          try {
            data = JSON.parse(event.data);
          } catch {
            data = { type: 'NEW_ACTIVITY', payload: { message: String(event.data) } };
          }

          // HANDSHAKE TELEMETRY
          if (data.id === 'connect_handshake') {
            callback({
              type: 'NEW_ACTIVITY',
              payload: {
                id: 'hs_res_' + Date.now().toString() + Math.random(),
                timestamp: new Date().toLocaleTimeString(),
                message: `<span style="color: #60a5fa; font-weight: bold;">[CONNECTION INFO]</span> Handshake Response for <b>${endpointPath}</b>: <br/>${JSON.stringify(data.result || data.error || data)}`,
                agentId: 'system',
                agentName: `${endpointPath.includes('remote') ? 'Cloud' : 'Local'} Sniffer`
              }
            });
          }
          
          // Traffic Sniffer: Let's log raw traffic directly to the activity feed!
          if (data.id !== 'req_api_usage' && data.type !== 'AGENTS_UPDATE' && data.type !== 'event/health' && data.event !== 'tick') {
            const prefix = endpointPath.includes('remote') ? '[REMOTE WS IN]' : '[LOCAL WS IN]';
            callback({
              type: 'NEW_ACTIVITY',
              payload: {
                id: 'raw_ws_' + Date.now().toString() + Math.random(),
                timestamp: new Date().toLocaleTimeString(),
                message: `<span style="color: ${endpointPath.includes('remote') ? '#a78bfa' : '#34d399'}">${prefix}:</span> ${rawString.substring(0, 200) + (rawString.length > 200 ? '...' : '')}`,
                agentId: 'system',
                agentName: 'Traffic Sniffer'
              }
            });
          }

          const rawPayload = data.payload || data;

          if (data.type === 'res' && data.id === 'req_api_usage' && rawPayload.providers) {
            // Debug Log: Show EVERY provider reported by the gateway
            callback({
              type: 'NEW_ACTIVITY',
              payload: {
                id: 'usage_all_debug_' + Date.now().toString() + Math.random(),
                timestamp: new Date().toLocaleTimeString(),
                message: `<span style="color: #6366f1; font-weight: bold;">[FULL USAGE SNIFFER] (${endpointPath.includes('remote') ? 'Cloud' : 'Local'})</span> Detected Providers: <br/>${JSON.stringify(rawPayload.providers)}`,
                agentId: 'system',
                agentName: 'Usage Auditor'
              }
            });

            callback({ 
              type: 'API_USAGE_UPDATE', 
              payload: { 
                source: endpointPath.includes('remote') ? 'remote' : 'local', 
                providers: rawPayload.providers
              } 
            });
            return;
          }
          
          if (data.type === 'res' && rawPayload.type === 'hello-ok') {
            const agentsList = rawPayload.snapshot?.agents || [];
            const uiAgents = agentsList.map(a => {
              const id = (endpointPath.includes('remote') ? 'remote-' : '') + a.agentId;
              const name = (endpointPath.includes('remote') ? '[Cloud] ' : '') + (a.name || a.agentId);
              
              if (a.sessions?.recent?.length > 0) {
                const latest = a.sessions.recent[0];
                if (latest && latest.key) {
                  latestSessionKeys[id] = latest.key;
                }
              }

              return { id, name, model: a.model || 'Online', status: 'Active', uptime: 'Online' };
            });
            callback({ type: 'AGENTS_UPDATE', payload: uiAgents });
            return;
          }
          
          const agentName = rawPayload.agent_name || rawPayload.agentName || rawPayload.name || rawPayload.agent || null;
          let agentId = rawPayload.agent_id || rawPayload.agentId || rawPayload.id || rawPayload.agent || 'openclaw-agent';
          
          if (endpointPath.includes('remote')) {
            agentId = 'remote-' + agentId;
          }

          if (agentName) {
            const finalName = (endpointPath.includes('remote') ? '[Cloud] ' : '') + agentName;
            callback({
              type: 'DYNAMIC_AGENT_DISCOVERY',
              payload: {
                id: agentId,
                name: finalName,
                model: rawPayload.model || 'Unknown',
                status: rawPayload.status || 'Active',
                uptime: 'Online'
              }
            });
          }

          if (data.type) {
            // Health events dispatch full agent snapshots!
            if (data.type === 'event' && data.event === 'health' && data.payload?.agents) {
              const uiAgents = data.payload.agents.map(a => {
                const id = (endpointPath.includes('remote') ? 'remote-' : '') + a.agentId;
                const name = (endpointPath.includes('remote') ? '[Cloud] ' : '') + (a.name || a.agentId);
                
                if (a.sessions?.recent?.length > 0) {
                  const latest = a.sessions.recent[0];
                  if (latest && latest.key) {
                    latestSessionKeys[id] = latest.key;
                  }
                }

                return { id, name, model: a.model || 'Online', status: 'Active', uptime: 'Online' };
              });
              callback({ type: 'AGENTS_UPDATE', payload: uiAgents });
            }

            // Agent events dispatch streaming multi-part text responses!
            if (data.type === 'event' && data.event === 'agent' && data.payload) {
              const pl = data.payload;
              if (pl.stream === 'assistant' || pl.stream === 'user') {
                const sessionParts = (pl.sessionKey || '').split(':');
                const extractedAgentId = sessionParts[1] || 'openclaw-agent';
                const aId = (endpointPath.includes('remote') ? 'remote-' : '') + extractedAgentId;
                let aName = (endpointPath.includes('remote') ? '[Cloud] ' : '') + extractedAgentId;
                
                if (pl.sessionKey) latestSessionKeys[aId] = pl.sessionKey;
                
                callback({
                  type: 'CHAT_MESSAGE',
                  payload: {
                    id: 'run_' + pl.runId,
                    timestamp: new Date(pl.ts || Date.now()).toLocaleTimeString(),
                    agentId: aId,
                    agentName: agentName || aName,
                    sender: pl.stream === 'assistant' ? 'agent' : 'user',
                    text: pl.data?.text || pl.data?.delta || '',
                    sessionKey: pl.sessionKey,
                    isStreaming: true,
                    ...pl.data
                  }
                });
              }
            }

            if (data.type === 'event' && data.event === 'chat' && data.payload) {
              let chatText = extractChatText(data.payload.text || data.payload.message || data.payload.content || data.payload) || '(empty message)';
              let definitiveAgentId = agentId;
              let definitiveAgentName = agentName;
               
              if (definitiveAgentId === 'openclaw-agent' || definitiveAgentId === 'remote-openclaw-agent') {
                const cSession = data.payload.sessionKey || '';
                if (cSession) latestSessionKeys[definitiveAgentId] = cSession;
                const parts = cSession.split(':');
                if (parts[1]) {
                  definitiveAgentId = (endpointPath.includes('remote') ? 'remote-' : '') + parts[1];
                  if (!definitiveAgentName) definitiveAgentName = parts[1];
                }
              }
               
              callback({
                type: 'CHAT_MESSAGE',
                payload: {
                  id: data.payload.id || 'chat_' + Date.now().toString() + Math.random(),
                  timestamp: new Date().toLocaleTimeString(),
                  agentId: definitiveAgentId,
                  agentName: (endpointPath.includes('remote') ? '[Cloud] ' : '') + (definitiveAgentName || data.payload.agentName || definitiveAgentId),
                  sender: data.payload.sender || 'agent',
                  text: chatText,
                  sessionKey: data.payload.sessionKey,
                  ...data.payload
                }
              });
            } else if (data.type === 'event' && data.event !== 'chat') {
              let activityMessage = data.event;
              if (data.payload) {
                if (typeof data.payload === 'string') {
                  activityMessage += ` - ${data.payload}`;
                } else if (data.payload.name) {
                  activityMessage += ` - ${data.payload.name}`;
                } else if (data.payload.message) {
                  activityMessage += ` - ${data.payload.message}`;
                } else {
                  activityMessage += ` - executed`;
                }
              }
              callback({
                type: 'NEW_ACTIVITY',
                payload: {
                  id: Date.now().toString() + Math.random(),
                  timestamp: new Date().toLocaleTimeString(),
                  message: `Event: ${activityMessage}`,
                  agentId: agentId,
                  agentName: (endpointPath.includes('remote') ? '[Cloud] ' : '') + (agentName || data.payload?.agentName || agentId),
                  sessionKey: data.payload?.sessionKey,
                  ...data.payload
                }
              });
            }

            if (data.type === 'NEW_ACTIVITY' && data.payload) {
              data.payload.agentName = (endpointPath.includes('remote') ? '[Cloud] ' : '') + (agentName || data.payload.agentName);
              data.payload.agentId = agentId;
              callback(data);
            } else if (data.type !== 'event' && data.type !== 'NEW_ACTIVITY') {
              callback(data);
            }
          } else {
            callback({
              type: 'NEW_ACTIVITY',
              payload: {
                id: Date.now().toString() + Math.random(),
                timestamp: new Date().toLocaleTimeString(),
                message: String(event.data),
                agentId: agentId,
                agentName: (endpointPath.includes('remote') ? '[Cloud] ' : '') + agentName
              }
            });
          }
        } catch (e) {
          console.error("Error parsing WS data", e);
        }
      };

      ws.onerror = (err) => console.error(`WebSocket error ${endpointPath}:`, err);
      ws.onclose = () => {
        console.log(`WebSocket closed ${endpointPath}.`);
        if (endpointPath.includes('remote')) {
          activeConnections.remote = null;
        } else {
          activeConnections.local = null;
        }
        handleFailure();
      };
    } catch (err) {
      handleFailure();
    }
    
    if (endpointPath.includes('remote')) {
      activeConnections.remote = ws;
    } else {
      activeConnections.local = ws;
    }
    
    return { ws, connectionTimeout };
  }

  // Connect to gateways
  let connLocal = null, connRemote = null;
  if (typeof __OPENCLAW_TOKEN__ !== 'undefined' && __OPENCLAW_TOKEN__) {
    expectedConnections++;
    connLocal = createConnection('/openclaw-ws', __OPENCLAW_TOKEN__);
  }
  
  if (typeof __REMOTE_GATEWAY_TOKEN__ !== 'undefined' && __REMOTE_GATEWAY_TOKEN__) {
    expectedConnections++;
    connRemote = createConnection('/openclaw-remote-ws', __REMOTE_GATEWAY_TOKEN__);
  }

  if (expectedConnections === 0) {
    callback({ type: 'STATUS', payload: { status: 'No Configuration' } });
  }

  return () => {
    [connLocal, connRemote].filter(Boolean).forEach(c => {
      if (c.connectionTimeout) clearTimeout(c.connectionTimeout);
      if (c.ws) {
        c.ws.onclose = null;
        c.ws.close();
      }
    });
    if (mockInterval) clearInterval(mockInterval);
  };
}
