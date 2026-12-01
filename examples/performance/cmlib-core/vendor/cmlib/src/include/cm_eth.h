#ifndef CM_ETH_H
#define CM_ETH_H
#include "cm_dev.h"
#include "cm_msg_queue.h"
#include "cm_os.h"

enum {
    CM_ETH_EINVAL   = -1,
    CM_ETH_ETIMEOUT = -2,
    CM_ETH_EIO      = -3,
    CM_ETH_ENOTSUP  = -4,
    CM_ETH_EBUSY    = -5,
    CM_ETH_ENODEV   = -6,
    CM_ETH_EMSGSIZE = -7,
    CM_ETH_ENOMEM   = -8
};
/* 帧从目的MAC起，不含前导码/SFD/FCS；支持普通帧及单层VLAN。 */
#define CM_ETH_MIN_FRAME 14U
#define CM_ETH_MAX_FRAME 1518U
typedef struct cm_eth_config {
    uint8_t  mac[6];
    uint16_t speed;
    uint8_t  full_duplex, promiscuous;
} cm_eth_config_t;
typedef struct cm_eth_stats {
    uint32_t rx_frames, rx_bytes, rx_delivered, rx_truncated, rx_overflow;
    uint32_t rx_errors, rx_stopped, rx_dma_unavailable;
    uint32_t tx_submitted, tx_bytes, tx_completed, tx_busy, tx_errors,
        tx_aborted;
    uint32_t dma_fatal;
} cm_eth_stats_t;
typedef struct cm_eth_ops {
    int (*configure)(void* arg, const cm_eth_config_t* config);
    int (*start)(void* arg);
    int (*stop)(void* arg);
    /* 成功必须复制/接管整帧并返回size；不支持部分提交。 */
    int (*transmit)(void* arg, const uint8_t* frame, uint32_t size);
} cm_eth_ops_t;
typedef struct cm_eth_info {
    const char*         name;
    const cm_eth_ops_t* ops;
    void*               arg;
    void*               rx_buffer;
    uint32_t            rx_capacity, lock_timeout_ms;
} cm_eth_info_t;
typedef struct cm_eth {
    cm_dev_t             dev;
    const cm_eth_info_t* info;
    cm_msg_queue_t       rx;
    cmos_mutex_t         rx_lock, tx_lock;
    cm_eth_stats_t       stats;
    uint8_t              configured;
    volatile uint8_t     started;
} cm_eth_t;
enum {
    CM_ETH_CTL_CONFIG = 0x45544800U,
    CM_ETH_CTL_START,
    CM_ETH_CTL_STOP,
    CM_ETH_CTL_STATS,
    CM_ETH_CTL_CLEAR_STATS,
    CM_ETH_CTL_FLUSH_RX
};
typedef enum cm_eth_hw_event {
    CM_ETH_HW_RX_ERROR,
    CM_ETH_HW_RX_UNAVAILABLE,
    CM_ETH_HW_TX_DONE,
    CM_ETH_HW_TX_ERROR,
    CM_ETH_HW_TX_ABORTED,
    CM_ETH_HW_DMA_FATAL
} cm_eth_hw_event_t;
#ifdef __cplusplus
extern "C" {
#endif
/* 实例/info/缓冲长期有效。注册不访问硬件；接口用于线程上下文。
 * read每次消费一帧；不足返回EMSGSIZE，缓冲中的片段无效，空队列返回0。
 * write正值仅表示整帧已接管，DMA完成另计统计。配置只允许停止时执行。
 * stop成功后清RX队列；后端停止失败保留started/队列，不能回收DMA内存。
 * 后端已停止但清队列锁失败时，started=0，返回锁错误，可重试stop。
 * 后端遵守stop与RX生产者串行化；本层不创建线程/PHY轮询。 */
int       cm_eth_register(cm_eth_t* eth, const cm_eth_info_t* info);
cm_eth_t* cm_eth_find(const char* name);
int       cm_eth_configure(cm_eth_t* eth, const cm_eth_config_t* config);
int       cm_eth_start(cm_eth_t* eth);
int       cm_eth_stop(cm_eth_t* eth);
int       cm_eth_get_stats(cm_eth_t* eth, cm_eth_stats_t* stats);
/* 后端线程调用；push仅入队，满则保留旧帧，返回EBUSY。
 * notify须在释放后端锁后调用，避免回调再次读写/停止导致死锁。
 * 通知只作可读提示，data=NULL；上层应持续读取到空。 */
int  cm_eth_rx_push(cm_eth_t* eth, const void* frame, uint32_t size);
void cm_eth_rx_notify(cm_eth_t* eth, uint32_t size);
void cm_eth_note(cm_eth_t* eth, cm_eth_hw_event_t event, uint32_t count);
#ifdef __cplusplus
}
#endif
#endif
