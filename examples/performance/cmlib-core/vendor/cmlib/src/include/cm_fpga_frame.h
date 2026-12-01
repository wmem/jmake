#ifndef CM_FPGA_FRAME_H
#define CM_FPGA_FRAME_H

#include "cm_fpga.h"

enum {
    CM_FPGA_FRAME_EMSGSIZE         = -10,
    CM_FPGA_FRAME_ESTALE           = -11,
    CM_FPGA_FRAME_ECOMMAND         = -12,
    CM_FPGA_FRAME_CTL_LAST_RX_SIZE = 1,
};

/* 只读诊断阶段，数值与驱动现有状态一致；不改变传输或恢复语义。 */
typedef enum {
    CM_FPGA_FRAME_PHASE_IDLE,
    CM_FPGA_FRAME_PHASE_SNAPSHOT_GO,
    CM_FPGA_FRAME_PHASE_SNAPSHOT_WAIT,
    CM_FPGA_FRAME_PHASE_SNAPSHOT_READ,
    CM_FPGA_FRAME_PHASE_READ,
    CM_FPGA_FRAME_PHASE_CLEAR_GO,
    CM_FPGA_FRAME_PHASE_CLEAR_WAIT,
    CM_FPGA_FRAME_PHASE_WRITE
} cm_fpga_frame_phase_t;

typedef enum {
    CM_FPGA_FRAME_OBSERVE_BEGIN,
    CM_FPGA_FRAME_OBSERVE_RESULT,
    CM_FPGA_FRAME_OBSERVE_RETURN
} cm_fpga_frame_observe_event_t;

typedef struct {
    uint32_t event, phase, address, length, writing, stream, channel;
    uint32_t tag, frame_size, head_id_valid;
    uint64_t head_id;
    uint32_t transport_pending, protocol_pending, sn, protocol_op;
    uint32_t result_valid, remote_status, remote_info;
    int      result;
} cm_fpga_frame_observation_t;

/* 回调只在调用线程内同步执行，BEGIN位于可能阻塞的RPC之前，RESULT在返回之后，
 * RETURN在API释放帧锁之前。记录仅在回调期间有效；不得阻塞、访问设备、取得业务锁、
 * 再入帧/协议API或修改实例。观察者自行将值复制到独立RAM；未配置时不产生回调。 */
typedef void (*cm_fpga_frame_observer_t)(
    void*                              arg,
    const cm_fpga_frame_observation_t* value);

typedef struct cm_fpga_frame_info {
    const char* name;
    cm_fpga_t*  fpga;
    uint32_t    tx_base, rx_base;
    uint8_t     channel;
    uint16_t    max_frame_bytes;
    uint8_t* scratch; /* 独立的完整RX帧暂存，不与cm_fpga工作区重叠。 */
    uint32_t                 scratch_capacity, lock_timeout_ms;
    cm_fpga_frame_observer_t observer;
    void*                    observer_arg;
} cm_fpga_frame_info_t;

typedef struct cm_fpga_frame {
    cm_dev_t                    dev;
    const cm_fpga_frame_info_t* info;
    cmos_mutex_t                lock;
    uint32_t                    tag, words[16], last_rx_size;
    uint64_t                    head_id;
    uint16_t                    frame_size;
    uint8_t                     phase, transport_pending;
    cm_fpga_result_t            result;
} cm_fpga_frame_t;

#ifdef __cplusplus
extern "C" {
#endif

/* 实例零初始化，info和scratch长期有效；每对队列只能注册一个实例。
 * 注册只建立cm_dev，不修改FPGA队列控制、MAC或PHY策略。
 * 布局使用随库交付的PeakRDL队列头，板级需与其fpga-ip依赖核对一致。 */
int cm_fpga_frame_register(cm_fpga_frame_t*            frame,
                           const cm_fpga_frame_info_t* info);
int cm_fpga_frame_deinit(cm_fpga_frame_t* frame);

/* 一次操作一帧。空RX返回0；成功返回帧长。短缓冲仍按ID Clear这一帧，
 * 返回EMSGSIZE，actual反馈完整长度，复制的前缀无效。只有Read和Clear均
 * 确认成功才修改应用缓冲区。出错后未决操作必须调用retry恢复，禁止跳过。 */
int cm_fpga_frame_read(cm_fpga_frame_t* frame,
                       void*            data,
                       uint32_t         capacity,
                       uint32_t*        actual);
int cm_fpga_frame_write(cm_fpga_frame_t* frame,
                        const void*      data,
                        uint32_t         size);
/* 保留原SN、队列tag和head ID，恢复未决Write或Read/Clear；写重试可NULL/0。
 * 读重试须提供接收缓冲区，成功/短帧语义同read。不能盲目reset协议会话。 */
int cm_fpga_frame_retry(cm_fpga_frame_t* frame,
                        void*            data,
                        uint32_t         capacity,
                        uint32_t*        actual);

#ifdef __cplusplus
}
#endif
#endif
