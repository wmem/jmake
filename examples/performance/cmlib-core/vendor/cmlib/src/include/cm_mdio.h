#ifndef CM_MDIO_H
#define CM_MDIO_H

#include "cm_obj.h"
#include "cm_os.h"

/* 总线只承载寄存器事务；PHY 复位和 IRQ 不属于 MDIO。 */
typedef enum cm_mdio_op {
    CM_MDIO_C22_READ  = 0,
    CM_MDIO_C22_WRITE = 1,
    CM_MDIO_C45_READ  = 2,
    CM_MDIO_C45_WRITE = 3,
} cm_mdio_op_t;
#define CM_MDIO_CAP_C22 0x03U
#define CM_MDIO_CAP_C45 0x0cU
enum {
    CM_MDIO_EINVAL   = -1,
    CM_MDIO_ETIMEOUT = -2,
    CM_MDIO_EIO      = -3,
    CM_MDIO_ENOTSUP  = -4,
    CM_MDIO_EBUSY    = -5,
    CM_MDIO_ENODEV   = -6,
    CM_MDIO_EPROTO   = -7,
    CM_MDIO_ENOMEM   = -8,
};

typedef struct cm_mdio_request {
    cm_mdio_op_t op;
    uint8_t      phy_addr, dev_addr;
    uint16_t     reg_addr, data;
} cm_mdio_request_t;

typedef struct cm_mdio_ops {
    /* 线程上下文、调用者持锁；成功0。读失败不得发布数据。
     * 写成功只证明事务发出，关键配置由调用者读回。 */
    int (*transfer)(void*                    arg,
                    const cm_mdio_request_t* request,
                    uint16_t*                data);
} cm_mdio_ops_t;

typedef struct cm_mdio {
    cm_obj_t             obj;
    const cm_mdio_ops_t* ops;
    void*                arg;
    cmos_mutex_t         lock;
    uint32_t             timeout_ms;
    uint8_t              caps;
} cm_mdio_t;

#ifdef __cplusplus
extern "C" {
#endif
/* 实例零初始化，名称/ops/arg 长期有效；注册/注销不与访问并发。 */
int        cm_mdio_register(cm_mdio_t*           bus,
                            const char*          name,
                            const cm_mdio_ops_t* ops,
                            void*                arg,
                            uint8_t              caps,
                            uint32_t             timeout_ms);
cm_mdio_t* cm_mdio_find(const char* name);
int        cm_mdio_unregister(cm_mdio_t* bus);
int        cm_mdio_lock(cm_mdio_t* bus);
void       cm_mdio_unlock(cm_mdio_t* bus);
/* 普通调用自动加锁；分页/MMD序列先lock，再多次调用locked，最后unlock。
 * 两种读接口均仅在成功时更新输出。不得递归混用自动加锁接口。 */
int cm_mdio_transfer(cm_mdio_t*               bus,
                     const cm_mdio_request_t* request,
                     uint16_t*                data);
int cm_mdio_transfer_locked(cm_mdio_t*               bus,
                            const cm_mdio_request_t* request,
                            uint16_t*                data);
/* C22寄存器13/14间接访问MMD；与总线的原生C45事务不同。
 * 调用者已持锁，锁须覆盖完整地址/数据序列。 */
int cm_mdio_mmd_read_locked(cm_mdio_t* bus,
                            uint8_t    address,
                            uint8_t    dev,
                            uint16_t   reg,
                            uint16_t*  data);
int cm_mdio_mmd_write_locked(cm_mdio_t* bus,
                             uint8_t    address,
                             uint8_t    dev,
                             uint16_t   reg,
                             uint16_t   data);
int cm_mdio_read(cm_mdio_t* bus, uint8_t addr, uint16_t reg, uint16_t* data);
int cm_mdio_write(cm_mdio_t* bus, uint8_t addr, uint16_t reg, uint16_t data);
#ifdef __cplusplus
}
#endif
#endif
