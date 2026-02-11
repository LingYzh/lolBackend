const sql = require('mssql');

// SQL Server 配置
const config = {
    server: 'LAPTOP-MKBV5I9V',
    database: 'LOL',
    user: '6928T',
    password: '9939',
    options: {
        trustedConnection: true,
        useUTC: false,
        trustServerCertificate: true,
        instanceName: '' // 默认实例留空
    }
};

// 创建连接池
let pool;

async function initDatabase() {
    try {
        pool = await sql.connect(config);
        console.log('✓ 成功连接到 SQL Server');
        return pool;
    } catch (err) {
        console.error('✗ 数据库连接失败:', err);
        throw err;
    }
}

// 获取连接池
function getPool() {
    if (!pool) {
        throw new Error('数据库未初始化，请先调用 initDatabase()');
    }
    return pool;
}

// 关闭连接
async function closeDatabase() {
    if (pool) {
        await pool.close();
        console.log('✓ 数据库连接已关闭');
    }
}

module.exports = {
    initDatabase,
    getPool,
    closeDatabase,
    sql // 导出 sql 对象，用于类型定义
};