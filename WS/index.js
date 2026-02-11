const WebSocket = require('ws');
const { ranks } = require('../data/rank.js');

// 存储所有连接的客户端
const clients = new Set();
const registered = new Set();
const teams = new Set();

/**
 * 初始化 WebSocket 服务器
 * @param {http.Server} server - HTTP 服务器实例
 * @returns {WebSocket.Server} WebSocket 服务器实例
 */
function initWebSocket(server) {
    const wss = new WebSocket.Server({ server });
    console.log('WebSocket 服务器已创建');

    // WebSocket 连接处理
    wss.on('connection', (ws, req) => {
        console.log('🔌 新的 WebSocket 连接');

        // 添加到客户端集合
        clients.add(ws);

        // 获取客户端 IP
        const clientIp = req.socket.remoteAddress;
        console.log(`客户端 IP: ${clientIp}`);

        // 接收消息
        ws.on('message', (message) => {
            let data = JSON.parse(message);
            console.log('📨 收到消息:', data);
            handleMessage(ws, data);
        });

        // 连接关闭
        ws.on('close', () => {
            clients.delete(ws);
            // 从已注册列表中移除
            registered.forEach(item => {
                if (item.ws === ws) {
                    registered.delete(item);
                }
            });
            teams.forEach(item => {
                item.teamMember.forEach(i => {
                    if (i.ws === ws) {
                        if (i.data.userData.name === item.captain) {
                            teams.delete(item); // Remove the entire team object
                        }else {
                            item.teamMember = item.teamMember.filter(i => i.ws !== ws);
                        }
                    }
                });
            })
            BCUser();
            console.log('🔌 WebSocket 连接已关闭');
        });

        // 错误处理
        ws.on('error', (error) => {
            console.error('❌ WebSocket 错误:', error);
        });

        // 同步用户列表
        BCUser();

        // 发送欢迎消息
        ws.send(JSON.stringify({
            type: 'welcome',
            message: '欢迎连接到 WebSocket 服务器',
            timestamp: Date.now()
        }));
    });

    return wss;
}

/**
 * 处理 WebSocket 消息
 * @param {WebSocket} ws - WebSocket 连接实例
 * @param {object|Buffer} data - 收到的消息
 */
function handleMessage(ws, data) {
    try {
        // 尝试解析 JSON 消息
        console.log(data);

        // 处理不同类型的消息
        switch (data.type) {
            case 'ping':
                ws.send(JSON.stringify({
                    type: 'pong',
                    timestamp: Date.now(),
                    pingId: data.pingId
                }));
                break;

            case 'echo':
                ws.send(JSON.stringify({
                    type: 'echo',
                    data: data.message
                }));
                broadcast({ type: 'echo', data: data.message }, ws);
                break;

            case 'join':
                handleJoin(ws, data.message);
                break;

            case 'dismiss': {
                handleDismiss(ws, data.message);
                break;
            }

            case 'newTeam': {
                handleNewTeam(ws, data.message);
                break;
            }

            default:
                ws.send(JSON.stringify({
                    type: 'error',
                    data: '未知的消息类型'
                }));
        }
    } catch (err) {
        // 如果不是 JSON，直接回显
        ws.send(`服务器收到: ${JSON.stringify(data)}`);
    }
}

/**
 * 处理用户加入
 * @param {WebSocket} ws - WebSocket 连接实例
 * @param {Object} userData - 用户数据
 */
function handleJoin(ws, userData) {
    // 检查是否有同名用户
    if (Array.from(registered).some(i => i.data.userData.name === userData.data.name)) {
        ws.send(JSON.stringify({
            type: 'join',
            data: {
                code: 1,
                msg: '已有同名者'
            }
        }));
        return;
    }

    // 检查是否已加入
    if (Array.from(registered).some(i => i.ws === ws)) {
        ws.send(JSON.stringify({
            type: 'join',
            data: {
                code: 2,
                msg: '你已加入'
            }
        }));
        return;
    }

    // 如果是队长，创建队伍
    if (userData.data.type === 'captain') {
        if (teams.size >= 2) {
            BCUser();
            ws.send(JSON.stringify({
                type: 'join',
                data: {
                    code: 3,
                    msg: '已经存在两支队伍'
                }
            }));
        }else {
            if (Array.from(teams).some(i => i.teamName === userData.data.team)) {
                BCUser();
                ws.send(JSON.stringify({
                    type: 'join',
                    data: {
                        code: 4,
                        msg: '已存在同名队伍'
                    }
                }));
            }else {
                teams.add({
                    teamName: userData.data.team,
                    captain: userData.data.name,
                    teamMember: [{ ws, userData }]
                });
                // 添加到已注册列表
                registered.add({
                    ws,
                    userData
                });

                ws.send(JSON.stringify({
                    type: 'join',
                    data: {
                        code: 0,
                        msg: '成功加入',
                        userInfo: {ws, userData}
                    }
                }));

                BCUser();
            }
        }
    }else {
        // 添加到已注册列表
        registered.add({
            ws,
            userData
        });

        ws.send(JSON.stringify({
            type: 'join',
            data: {
                code: 0,
                msg: '成功加入',
                userInfo: {
                    ws,
                    userData
                }
            }
        }));

        BCUser();
    }
}

/**
 * 处理队长解散小队
 * @param {WebSocket} ws - WebSocket 连接实例
 * @param {Object} userData - 用户数据
 */
function handleDismiss(ws, userData) {
    // console.log(userData)
    teams.forEach(item => {
        if (item.captain === userData.data.name) {
            item.teamMember.forEach(i => {
                i.ws.send(JSON.stringify({
                    type: 'public',
                    data: {
                        code: 0,
                        msg: `小队[${item.teamName}]已解散`
                    }
                }));
            });
            teams.delete(item);
        }
    });
    registered.forEach(item => {
        if (item.ws === ws) {
            item.data.type = 'teamMember';
            item.data.team = null;
        }
    });
    BCUser();
}

/**
 * 处理新小队
 * @param {WebSocket} ws - WebSocket 连接实例
 * @param {Object} userData - 用户数据
 */
function handleNewTeam(ws, userData) {
    let teamList = Array.from(teams);
    if (teamList.some(i => i.teamName === userData)) {
        ws.send(JSON.stringify({
            type: 'msg',
            data: {
                code: 1,
                msg: '已存在同名队伍',
                color: 'error'
            }
        }));
    }else {
        let newTeam = {}
        console.log(registered)
        registered.forEach(item => {
            if (item.ws === ws) {
                item.userData.data.type = 'captain';
                item.userData.data.team = userData;
                newTeam = {
                    teamName: userData,
                    captain: item.userData.data.name,
                    teamMember: [item]
                };
            }
        });
        teams.add(newTeam);
        ws.send(JSON.stringify({
            type: 'msg',
            data: {
                code: 0,
                text: '成功创建小队',
                color: 'success'
            }
        }))
        BCUser();
    }
}

/**
 * 广播函数：向所有连接的客户端发送消息
 * @param {Object} data - 要发送的数据
 * @param {WebSocket} exclude - 要排除的客户端（通常是消息发送者）
 */
function broadcast(data, exclude = null) {
    const message = JSON.stringify(data);

    clients.forEach((client) => {
        // 排除指定的客户端
        if (client === exclude) return;

        // 只发送给连接状态正常的客户端
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
}

/**
 * 广播用户列表
 * @param {WebSocket} exclude - 要排除的客户端
 */
function BCUser(exclude = null) {
    let regiList = Array.from(registered);

    // 为每个用户添加等级信息
    regiList.forEach(item => {
        ranks.forEach(rank => {
            if (item.userData.data.rank === rank.value) {
                item.userData.data.rankName = rank.title;
                item.userData.data.color = rank.color;
            }
        });
    });

    const msg = JSON.stringify({
        userList: regiList,
        teamList: Array.from(teams),
        type: 'user',
    });

    clients.forEach((client) => {
        // 排除指定的客户端
        if (client === exclude) return;

        // 只发送给连接状态正常的客户端
        if (client.readyState === WebSocket.OPEN) {
            client.send(msg);
        }
    });
}

/**
 * 关闭所有 WebSocket 连接
 * @param {WebSocket.Server} wss - WebSocket 服务器实例
 */
function closeAllConnections(wss) {
    wss.clients.forEach((client) => {
        client.close();
    });
}

module.exports = {
    initWebSocket,
    broadcast,
    closeAllConnections,
    clients,
    registered,
    teams
};