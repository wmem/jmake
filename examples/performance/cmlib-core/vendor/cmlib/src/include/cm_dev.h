/**
 * \file cm_dev.h
 *
 * \brief Device interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_DEV_H_
#define __CM_DEV_H_

#include "cm_obj.h"

/** \brief New data callback */
typedef void (*cm_dev_new_data_t)(void*          p_arg,
                                  const uint8_t* p_data,
                                  uint32_t       len);

/** \brief Read data callback */
typedef int (*cm_dev_read_t)(void* p_arg, uint8_t* p_buf, uint32_t size);

/** \brief Write data callback */
typedef int (*cm_dev_write_t)(void*          p_arg,
                              const uint8_t* p_data,
                              uint32_t       size);

/** \brief Device control callback */
typedef int (*cm_dev_control_t)(void* p_arg, uint32_t ctr, void* arg);

/** \brief Device ops */
typedef struct cm_dev_ops {
    cm_dev_read_t    pfn_read;
    cm_dev_write_t   pfn_write;
    cm_dev_control_t pfn_control;
} cm_dev_ops_t;

/** \brief Device define */
typedef struct cm_dev {
    cm_obj_t            obj;
    const cm_dev_ops_t* p_ops;
    void*               p_arg;
    cm_dev_new_data_t   pfn_new_data;
    void*               p_data_arg;
} cm_dev_t;

/** \brief Reserve for common control */
typedef enum cm_dev_ctl {
    CM_DEV_CTL_RESERVER_START = 0xFFFFFF00,
    CM_DEV_CTL_RESERVER_END   = 0xFFFFFFFF,
} cm_dev_ctl_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Register a device
 * \param[in] p_device : Pointer to device memory
 * \param[in] name     : Device name
 * \param[in] p_ops    : Device interface
 * \param[in] p_arg    : Device interface argument
* \return 0 Register OK
*/
int cm_dev_register(cm_dev_t*           p_dev,
                    const char*         name,
                    const cm_dev_ops_t* p_ops,
                    void*               p_arg);

/**
 * \brief Find a device by name
 * \param[in] name : Device name
* \return !NULL Pointer to device device
*/
cm_dev_t* cm_dev_find(const char* name);

/**
 * \brief Read data from device
 * \param[in] p_device : Pointer to device
 * \param[in] p_buf    : Pointer to the buffer to save data
 * \param[in] size     : Buffer size
 * \return >=0 Data size has be read
 */
int cm_dev_read(cm_dev_t* p_device, void* p_buf, uint32_t size);

/**
 * \brief Write data to device
 * \param[in] p_device : Pointer to device
 * \param[in] p_buf    : Pointer to the buffer to save data
 * \param[in] size     : Data size
 * \return >= 0 Size has be write
 */
int cm_dev_write(cm_dev_t* p_device, const void* p_buf, uint32_t size);

/**
 * \brief Device control
 * \param[in] p_device : Pointer to device
 * \param[in] control  : Control code
 * \param[in] p_arg    : Control argument
 * \return Control Result
 */
int cm_dev_ctrl(cm_dev_t* p_device, uint32_t control, void* p_arg);

/**
 * \brief Notice device has new data to be read
 * \param[in] p_device : Pointer to common device
 * \param[in] p_data   : Pointer to data buffer
 * \param[in] size     : Data size
 * \return None
 */
void cm_dev_new_data(cm_dev_t* p_device, const void* p_data, uint32_t size);

/**
 * \brief Set the callback for common device when has new data
 * \note callback/context作为同一对发布。撤销后已经捕获的回调仍可晚到；
 *       上下文须保持到通知生产者实际退役。回调在短临界区外执行。
 * \param[in] p_device     : Pointer to common device
 * \param[in] pfn_new_data : Callback when has new data
 * \param[in] p_arg        : Callback argument
 * \return None
 */
void cm_dev_rx_hint(cm_dev_t*         p_device,
                    cm_dev_new_data_t pfn_new_data,
                    void*             p_arg);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_DEV_H_
