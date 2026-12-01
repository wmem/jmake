/**
 * \file cm_i2c.h
 *
 * \brief Common I2C interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_I2C_H_
#define __CM_I2C_H_

#include "cm_obj.h"

/** \brief I2C driver interface */
typedef struct cm_i2c_ops {
    int (*pfn_trans)(void*          p_arg,
                     uint8_t        addr,
                     const uint8_t* p_sbuf,
                     uint16_t       slen,
                     uint8_t*       p_rbuf,
                     uint16_t       rlen);
    int (*pfn_config)(void* p_arg, uint32_t speed);
} cm_i2c_ops_t;

/** \brief I2C Struct */
typedef struct cm_i2c {
    cm_obj_t            obj;
    const cm_i2c_ops_t* p_ops;
    void*               p_arg;
} cm_i2c_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Register a i2c device
 * \param[in] p_dev : Pointer to the i2c device
 * \param[in] name  : I2C device name
 * \param[in] p_ops : I2C driver interface
 * \param[in] p_arg : I2C driver arg
 * \return 0 Register OK
 */
int cm_i2c_register(cm_i2c_t*           p_dev,
                    const char*         name,
                    const cm_i2c_ops_t* p_ops,
                    void*               p_arg);

/**
 * \brief Find a device by name
 * \param[in] name : I2C device name
 * \return Pointer to the i2c device
 */
cm_i2c_t* cm_i2c_find(const char* name);

/**
 * \brief Configure the I2C device
 * \param[in] p_dev : Pointer to the i2c device
 * \param[in] speed : I2C speed
 * \return 0 Configure OK
 */
int cm_i2c_config(cm_i2c_t* p_dev, uint32_t speed);

/**
 * \brief I2C send data to i2c bus
 * \param[in] p_dev : Pointer to the i2c device
 * \param[in] addr  : Slave device address, only 7bit
 * \param[in] p_data: Pointer to the data buffer to be send
 * \param[in] length: Data size
 * \return > 0 Send size
 */
int cm_i2c_send(cm_i2c_t*   p_dev,
                uint8_t     addr,
                const void* p_data,
                uint16_t    length);

/**
 * \brief Receive the data from i2c device
 * \param[in] p_dev : Pointer to the i2c device
 * \param[in] addr  : Slave device address, only 7bit
 * \param[in] p_buf : Pointer to the data buffer to be receive
 * \param[in] length: Buffer size
 * \return Receive data size
 */
int cm_i2c_recv(cm_i2c_t* p_dev, uint8_t addr, void* p_buf, uint16_t length);

/**
 * \brief Send data to device and then receive data from device
 * \param[in] p_dev  : Pointer to the i2c device
 * \param[in] addr   : Slave device address, only 7bit
 * \param[in] p_sbuf : Pointer to the send data buffer
 * \param[in] slen   : Send data size
 * \param[in] p_rbuf : Pointer to the receive buffer
 * \param[in] rlen   : Receive buffer size
 * \return Receive data size
 */
int cm_i2c_send_recv(cm_i2c_t*   p_dev,
                     uint8_t     addr,
                     const void* p_sbuf,
                     uint16_t    slen,
                     void*       p_rbuf,
                     uint16_t    rlen);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_I2C_H_
