#ifndef CM_PHY_H
#define CM_PHY_H
#include "cm_dev.h"
#include "cm_mdio.h"

#define CM_PHY_10_HD      1U
#define CM_PHY_10_FD      2U
#define CM_PHY_100_HD     4U
#define CM_PHY_100_FD     8U
#define CM_PHY_1000_HD    16U
#define CM_PHY_1000_FD    32U
#define CM_PHY_AUTONEG    64U
#define CM_PHY_2500_FD    128U
#define CM_PHY_SPEED_CAPS 0xBFU

enum { CM_PHY_ROLE_KEEP = 0, CM_PHY_ROLE_MASTER, CM_PHY_ROLE_SLAVE };

typedef struct cm_phy_config {
    uint32_t advertised; /* 自协商使用能力掩码；不含 AUTONEG 标志。 */
    uint16_t speed; /* 强制模式速率；型号驱动决定支持范围。 */
    uint8_t  autoneg, full_duplex;
    uint8_t role; /* BASE-T1主从：KEEP保留现值；普通铜缆驱动只接受KEEP。 */
} cm_phy_config_t;
typedef struct cm_phy_status {
    uint16_t speed; /* 未解析/无链路为0，不猜测协商结果。 */
    uint8_t  link, full_duplex, autoneg, autoneg_complete;
} cm_phy_status_t;
typedef struct cm_phy cm_phy_t;
typedef struct cm_phy_driver {
    const char* name;
    /* 所有方法在总线锁内运行，只使用 transfer_locked；init不等待链路。 */
    int (*init)(cm_phy_t* phy, uint32_t* id, uint32_t* caps);
    int (*configure)(cm_phy_t* phy, const cm_phy_config_t* config);
    int (*status)(cm_phy_t* phy, cm_phy_status_t* status);
    int (*soft_reset)(cm_phy_t* phy);
    int (*loopback)(cm_phy_t* phy, int enabled); /* 可选，本地PHY数字回环。 */
} cm_phy_driver_t;
typedef int (*cm_phy_reset_t)(void* arg, int asserted);
typedef struct cm_phy_info {
    const char*            name;
    cm_mdio_t*             bus;
    uint8_t                address;
    const cm_phy_driver_t* driver;
    cm_phy_reset_t reset; /* 可选；控制单个 PHY，绝不放进 MDIO 总线。 */
    void*    reset_arg;
    uint32_t reset_hold_ms, reset_settle_ms, reset_timeout_ms;
    uint32_t expected_id, id_mask; /* 通用C22驱动必须提供非零掩码。 */
} cm_phy_info_t;
struct cm_phy {
    cm_dev_t             dev;
    const cm_phy_info_t* info;
    uint32_t             id, caps;
    uint8_t              initialized;
};
enum {
    CM_PHY_CTL_INIT = 0x50485900U,
    CM_PHY_CTL_CONFIG,
    CM_PHY_CTL_STATUS,
    CM_PHY_CTL_SOFT_RESET,
    CM_PHY_CTL_HARD_RESET,
    CM_PHY_CTL_LOOPBACK
};
#ifdef __cplusplus
extern "C" {
#endif
/* 实例零初始化，info长期有效。注册不访问硬件，不创建线程/IRQ服务。
 * 初始化/配置/查询为有界阻塞线程操作，失败不发布查询输出。
 * 复位后 initialized 清零，必须重新 init 后才能配置/查询。 */
int       cm_phy_register(cm_phy_t* phy, const cm_phy_info_t* info);
cm_phy_t* cm_phy_find(const char* name);
int       cm_phy_init(cm_phy_t* phy);
int       cm_phy_configure(cm_phy_t* phy, const cm_phy_config_t* config);
int       cm_phy_get_status(cm_phy_t* phy, cm_phy_status_t* status);
int       cm_phy_soft_reset(cm_phy_t* phy);
int       cm_phy_hard_reset(cm_phy_t* phy);
int       cm_phy_set_loopback(cm_phy_t* phy, int enabled);
extern const cm_phy_driver_t cm_phy_jl1111_driver;
extern const cm_phy_driver_t cm_phy_jl2121_driver;
extern const cm_phy_driver_t cm_phy_c22_driver;
extern const cm_phy_driver_t cm_phy_lan8670_c2_driver;
extern const cm_phy_driver_t cm_phy_yt8821_driver;
extern const cm_phy_driver_t cm_phy_88q2112_driver;
/* 标准 C22 辅助函数供型号驱动复用；调用者持锁。 */
int cm_phy_c22_init(cm_phy_t* phy, uint32_t* id, uint32_t* caps);
int cm_phy_c22_configure(cm_phy_t* phy, const cm_phy_config_t* config);
int cm_phy_c22_status(cm_phy_t* phy, cm_phy_status_t* status);
int cm_phy_c22_soft_reset(cm_phy_t* phy);
#ifdef __cplusplus
}
#endif
#endif
