#ifndef CM_MDIO_FPGA_H
#define CM_MDIO_FPGA_H
#include "cm_mdio.h"
#include "cm_fpga.h"
/* cm_mdio_apb 六寄存器 ABI v1；一个实例对应一个独占引擎。 */
typedef struct cm_mdio_fpga_info {
    const char* name;
    cm_fpga_t*  fpga;
    uint32_t    base, timeout_ms;
    uint16_t clkdiv; /* MDC=f_clk/(2*clkdiv)，至少4；必须满足板级延迟。 */
} cm_mdio_fpga_info_t;
typedef struct cm_mdio_fpga {
    cm_mdio_t                  bus;
    const cm_mdio_fpga_info_t* info;
    uint8_t                    inflight;
} cm_mdio_fpga_t;
#ifdef __cplusplus
extern "C" {
#endif
/* 不复位 FPGA/PHY，不丢弃 cm_fpga 未决请求。注册前核对 magic/version。
 * GO 结果不明或超时后保留 inflight；后续操作先确认旧事务完成才可提交。
 * 一组仅允许本实例管理；注册/销毁不与访问并发。 */
int cm_mdio_fpga_init(cm_mdio_fpga_t* dev, const cm_mdio_fpga_info_t* info);
#ifdef __cplusplus
}
#endif
#endif
