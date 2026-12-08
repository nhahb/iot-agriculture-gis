const cron = require('node-cron');

const deviceDataHistoryModel = require('../model/deviceData.model');
const refreshTokenModel = require('../model/refreshToken.model');
const notificationModel = require('../model/notification.model');
const pumpLogModel = require('../model/pumpLog.model');

const padNumber = (value) => {
    return String(value).padStart(2, '0');
};

/**
 * Chuyển Date thành định dạng DATETIME của MySQL:
 * YYYY-MM-DD HH:mm:ss
 */
const formatMysqlDateTime = (date) => {
    const year = date.getFullYear();

    const month = padNumber(
        date.getMonth() + 1
    );

    const day = padNumber(
        date.getDate()
    );

    const hour = padNumber(
        date.getHours()
    );

    const minute = padNumber(
        date.getMinutes()
    );

    const second = padNumber(
        date.getSeconds()
    );

    return (
        `${year}-${month}-${day} ` +
        `${hour}:${minute}:${second}`
    );
};

/**
 * Lấy khoảng thời gian của giờ hoàn chỉnh gần nhất.
 *
 * Nếu hiện tại là 10:27:
 * start = 09:00:00
 * end   = 10:00:00
 */
const getPreviousHourRange = (
    currentTime = new Date()
) => {
    const hourEnd = new Date(currentTime);

    hourEnd.setMinutes(0, 0, 0);

    const hourStart = new Date(
        hourEnd.getTime() - 60 * 60 * 1000
    );

    return {
        hourStart: formatMysqlDateTime(hourStart),
        hourEnd: formatMysqlDateTime(hourEnd)
    };
};

const backfillRecentHours = async (hours = 24) => {
    const safeHours = Math.min(Math.max(Number(hours) || 24, 1), 168);
    const hourEnd = new Date();
    hourEnd.setMinutes(0, 0, 0);

    const hourStart = new Date(
        hourEnd.getTime() - safeHours * 60 * 60 * 1000
    );

    const fromStr = formatMysqlDateTime(hourStart);
    const toStr = formatMysqlDateTime(hourEnd);

    const result = await deviceDataHistoryModel.aggregateHourlyRange(
        fromStr,
        toStr
    );

    return {
        from: fromStr,
        to: toStr,
        affectedRows: result.affectedRows
    };
};

const aggregatePreviousHour = async () => {
    // Tổng hợp 3 giờ hoàn chỉnh gần nhất để tránh sót giờ khi Render Free vừa thức dậy
    return backfillRecentHours(3);
};

/**
 * Khởi động các công việc tổng hợp lịch sử dữ liệu.
 */
const startHistoryAggregationJob = () => {
    /*
     * Chạy vào phút thứ 5 của mỗi giờ.
     *
     * Ví dụ:
     * 10:05 -> tổng hợp dữ liệu từ 09:00 đến trước 10:00
     * 11:05 -> tổng hợp dữ liệu từ 10:00 đến trước 11:00
     */
    cron.schedule(
        '5 * * * *',

        async () => {
            console.log(
                '[Hourly aggregation] Job started:',
                new Date().toISOString()
            );

            try {
                const result =
                    await aggregatePreviousHour();

                console.log(
                    '[Hourly aggregation] Completed:',
                    {
                        from: result.from,
                        to: result.to,
                        affectedRows:
                            result.affectedRows
                    }
                );
            } catch (error) {
                console.error(
                    '[Hourly aggregation] Failed:',
                    error
                );
            }
        },

        {
            name: 'hourly-device-data-aggregation',
            timezone: 'Asia/Ho_Chi_Minh',
            noOverlap: true
        }
    );

    const runDatabaseCleanup = async () => {
        try {
            const [realtimeRes, hourlyRes, tokenRes, notifRes, pumpRes] =
                await Promise.all([
                    deviceDataHistoryModel.cleanupOldRealtimeData(7),
                    deviceDataHistoryModel.cleanupOldHourlyData(90),
                    refreshTokenModel.cleanupExpiredRefreshTokens(),
                    notificationModel.cleanupOldReadNotifications(30),
                    pumpLogModel.cleanupOldPumpLogs(90),
                ]);

            console.log('[DB Cleanup] Completed:', {
                realtimeDeleted: realtimeRes.affectedRows,
                hourlyDeleted: hourlyRes.affectedRows,
                expiredTokensDeleted: tokenRes.affectedRows,
                readNotificationsDeleted: notifRes.affectedRows,
                pumpLogsDeleted: pumpRes.affectedRows,
            });
        } catch (error) {
            console.error('[DB Cleanup] Failed:', error.message);
        }
    };

    // Chạy dọn dẹp DB mỗi 6 giờ (đảm bảo chạy đều ngay cả khi Render Free ngủ qua nửa đêm)
    cron.schedule(
        '30 */6 * * *',
        runDatabaseCleanup,
        {
            name: 'periodic-database-cleanup',
            timezone: 'Asia/Ho_Chi_Minh',
            noOverlap: true
        }
    );

    // Chạy tổng hợp bù 48 giờ gần nhất sau khi server khởi động 10 giây (tránh mất giờ khi Render Free ngủ)
    setTimeout(async () => {
        try {
            const res = await backfillRecentHours(48);
            console.log('[Hourly backfill] Startup completed:', res);
        } catch (error) {
            console.error('[Hourly backfill] Startup failed:', error.message);
        }
    }, 10_000);

    // Chạy dọn 1 lần sau khi server khởi động 30 giây
    setTimeout(runDatabaseCleanup, 30_000);

    console.log(
        'History aggregation & DB cleanup jobs initialized'
    );
};

module.exports = startHistoryAggregationJob;