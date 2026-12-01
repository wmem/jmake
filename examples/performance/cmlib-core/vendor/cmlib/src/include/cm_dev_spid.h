/**
 * \file cm_dev_spid.h
 * \brief 将 SPI 设备注册为阻塞读写的 cm_dev。
 */

#ifndef __CM_DEV_SPID_H_
#define __CM_DEV_SPID_H_

#include "cm_dev.h"
#include "cm_spid.h"

typedef struct cm_dev_spid {
    cm_dev_t         parent;
    cm_spi_device_t* p_spid;
} cm_dev_spid_t;

#if defined(__cplusplus)
extern "C" {
#endif

/**
 * \brief 绑定已注册的 SPI 设备并注册 cm_dev。
 * \param p_dev 零初始化且生命周期覆盖设备使用期的实例，不支持重复初始化。
 * \param spid_name 已注册的 SPI 设备名称。
 * \param name 新注册的 cm_dev 名称。
 * \return 成功返回 0，失败返回负值。
 * \note 每次 cm_dev_read/write 最多 UINT16_MAX 字节，不复制或分段。
 *       成功返回字节数，失败返回负值；零长度不产生 SPI 事务。
 *       CS 和总线锁由 cm_spid 管理，不得对绑定设备手动 hold。
 *       读取使用 SPI 总线的 dummy 数据产生时钟，超时沿用底层配置。
 */
int cm_dev_spid_init(cm_dev_spid_t* p_dev,
                     const char*    spid_name,
                     const char*    name);

#if defined(__cplusplus)
}
#endif

#endif // __CM_DEV_SPID_H_
