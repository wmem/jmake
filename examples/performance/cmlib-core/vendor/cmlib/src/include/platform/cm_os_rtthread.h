#ifndef CM_OS_RTTHREAD_H
#define CM_OS_RTTHREAD_H

#include "cm_os.h"

#ifdef __cplusplus
extern "C" {
#endif

/* 平台集成及内核专项测试使用；业务线程仍通过 cmos_thread_create 创建。
 * 将 CMOS_PRO_* 转为 RT-Thread 优先级，保留 idle 级别；非法参数返回 -1。 */
int cmos_rtthread_priority(int priority);

#ifdef __cplusplus
}
#endif

#endif
