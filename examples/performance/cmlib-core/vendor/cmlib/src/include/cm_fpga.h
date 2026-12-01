/**
 * \file cm_fpga.h
 * \brief 基于完整报文 cm_dev 的 MCU–FPGA 请求/响应协议。
 */

#ifndef __CM_FPGA_H_
#define __CM_FPGA_H_

#include "cm_dev.h"
#include "cm_gpio.h"
#include "cm_os.h"

#define CM_FPGA_HEADER_SIZE 8U
#define CM_FPGA_CRC_SIZE    2U
#define CM_FPGA_MAX_PAYLOAD 65525U
/* 传输字节不填充；只为 DMA 尾部访问预留到 4 字节边界的存储容量。 */
#define CM_FPGA_BUFFER_SIZE(payload) (((uint32_t)(payload) + 13U) & ~3U)

typedef enum cm_fpga_status {
    CM_FPGA_STATUS_OK             = 0x00,
    CM_FPGA_STATUS_BAD_MAGIC      = 0x01,
    CM_FPGA_STATUS_BAD_VERSION    = 0x02,
    CM_FPGA_STATUS_BAD_OP         = 0x03,
    CM_FPGA_STATUS_BAD_ARG        = 0x04,
    CM_FPGA_STATUS_BAD_LEN        = 0x05,
    CM_FPGA_STATUS_BAD_ADDR       = 0x06,
    CM_FPGA_STATUS_BAD_ALIGN      = 0x07,
    CM_FPGA_STATUS_BUS_ERROR      = 0x10,
    CM_FPGA_STATUS_BUS_TIMEOUT    = 0x11,
    CM_FPGA_STATUS_NO_DATA        = 0x20,
    CM_FPGA_STATUS_NO_SPACE       = 0x21,
    CM_FPGA_STATUS_BUSY           = 0x22,
    CM_FPGA_STATUS_SEQ_ERROR      = 0x30,
    CM_FPGA_STATUS_INTERNAL_ERROR = 0xFF,
} cm_fpga_status_t;

enum {
    CM_FPGA_EINVAL   = -1,
    CM_FPGA_ETIMEOUT = -2,
    CM_FPGA_EIO      = -3,
    CM_FPGA_ECRC     = -4,
    CM_FPGA_EPROTO   = -5,
    CM_FPGA_EREMOTE  = -6,
    CM_FPGA_EPENDING = -7,
    CM_FPGA_ENOMEM   = -8,
    CM_FPGA_EBUSY    = -9,
};

typedef struct cm_fpga_result {
    uint8_t valid; /* 仅收到完整、CRC 正确且匹配当前请求的响应时为 1。 */
    uint8_t  status;
    uint16_t info;
} cm_fpga_result_t;

typedef enum cm_fpga_ready_mode {
    CM_FPGA_READY_EDGE = 0, /* 默认保留 GPIO 边沿通知。 */
    CM_FPGA_READY_LEVEL,    /* 只轮询 GPIO 电平，不占用中断线。 */
} cm_fpga_ready_mode_t;

typedef struct cm_fpga_info {
    const char* name;
    const char* device; /* 已注册的完整报文 cm_dev；不区分 UART/SPI/SDIO。 */
    uint8_t*          tx_buffer;
    uint8_t*          rx_buffer;
    uint32_t          tx_capacity, rx_capacity;
    int               ready_pin;
    uint32_t          ready_flags;
    uint8_t           ready_level;
    cm_gpio_int_pro_t ready_priority;
    uint32_t timeout_ms; /* 锁等待、READY 等待分别使用；不改底层设备超时。 */
    uint8_t retries; /* 初次尝试之外的自动重试次数。 */
    cm_fpga_ready_mode_t ready_mode;
} cm_fpga_info_t;

typedef struct cm_fpga {
    cm_obj_t              obj;
    const cm_fpga_info_t* info;
    cm_dev_t*             device;
    cmos_mutex_t          lock;
    cmos_sem_t            event;
    uint32_t              args;
    uint16_t              size, request_size, response_size;
    uint8_t               sn, op, pending;
} cm_fpga_t;

#if defined(__cplusplus)
extern "C" {
#endif

/**
 * \brief 初始化并注册协议实例，按配置选择 READY 边沿通知或电平轮询。
 * \note 实例必须零初始化；info、名字和两个缓冲区须长期有效。
 *       TX/RX 不重叠，地址 4 字节对齐，容量至少 12 字节，内存须满足底层
 *       设备要求（如 DMA 可访问 SRAM）。初始化/销毁不与调用并发。
 *       同一 cm_dev、READY 引脚或工作缓冲区只能由一个协议实例占用。
 */
int        cm_fpga_init(cm_fpga_t* fpga, const cm_fpga_info_t* info);
cm_fpga_t* cm_fpga_find(const char* name);
int        cm_fpga_deinit(cm_fpga_t* fpga);

/**
 * \brief 连续读写 32-bit 寄存器，address 是 24-bit 字节地址，count 是 word 数。
 * \note 成功返回字节数；寄存器值是本机 uint32_t，线上显式按小端编解码。
 *       stream 接口的 size 是完整帧字节数，不隐式 POP 或分段。
 *       所有接口在线程中阻塞，负值为本地错误或 EREMOTE；result 可为 NULL。
 *       只有成功才更新应用的接收缓冲区，参数不得与 TX/RX 工作区重叠。
 *       底层必须一次 write/read 完整报文，短收发按失败处理，不拼接。
 */
int cm_fpga_reg_read(cm_fpga_t*        fpga,
                     uint32_t          address,
                     uint32_t*         values,
                     uint16_t          count,
                     cm_fpga_result_t* result);
int cm_fpga_reg_write(cm_fpga_t*        fpga,
                      uint32_t          address,
                      const uint32_t*   values,
                      uint16_t          count,
                      cm_fpga_result_t* result);
int cm_fpga_stream_read(cm_fpga_t*        fpga,
                        uint8_t           channel,
                        void*             buffer,
                        uint16_t          size,
                        cm_fpga_result_t* result);
int cm_fpga_stream_write(cm_fpga_t*        fpga,
                         uint8_t           channel,
                         const void*       buffer,
                         uint16_t          size,
                         cm_fpga_result_t* result);

/**
 * \brief 重试工作区保存的未决请求，SN、Header、写 payload 和 CRC 均保持不变。
 * \note 读请求传输出缓冲区及字节容量；REG_READ 输出本机 uint32_t 数组。
 *       写请求可传 NULL/0。失败后应用原始发送缓冲区不必继续保留。
 *       未决请求解决前，新请求返回 EPENDING；重试次数沿用 info.retries。
 */
int cm_fpga_retry(cm_fpga_t*        fpga,
                  void*             buffer,
                  uint32_t          capacity,
                  cm_fpga_result_t* result);

/**
 * \brief 等候并接收一份原未决响应，全程无请求发送。
 * \note 读请求须提供输出缓冲区和字节容量，写请求须传 NULL/0。
 *       result 可为 NULL，输出和工作区必须不重叠。拒绝别名时不改写输出。
 *       匹配的响应推进 SN，包括有效的远端错误。结果有误时保留应用数据，
 *       收发、READY 或协议校验失败时保留原未决请求和 TX 工作区。
 */
int cm_fpga_receive_pending(cm_fpga_t* fpga,
                            void* buffer,
                            uint32_t capacity,
                            cm_fpga_result_t* result);

/**
 * \brief 对端和 Transport 已由调用者复位/排空后，清除未决请求并将 SN 置 0。
 * \note 此函数不执行硬件复位，READY 必须无效；不能用它忽略结果不明的写操作。
 */
int cm_fpga_reset(cm_fpga_t* fpga);

#if defined(__cplusplus)
}
#endif

#endif // __CM_FPGA_H_
