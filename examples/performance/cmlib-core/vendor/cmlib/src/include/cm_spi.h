/**
 * \file cm_spi.h
 *
 * \brief Common SPI interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_SPI_H_
#define __CM_SPI_H_

#include "cm_obj.h"

/** \brief SPI mode define
 * CPOL: Ideal SCK level,  0: ideal SCK level is low, 1: ideal SCK level is high
 * CPHA: Sample data edge, 0: first edge,             1: Second edge
 */
typedef enum cm_spi_mode {
    CM_SPI_MODE_CPOL0_CPHA0 = 0,
    CM_SPI_MODE_CPOL0_CPHA1,
    CM_SPI_MODE_CPOL1_CPHA0,
    CM_SPI_MODE_CPOL1_CPHA1,
} cm_spi_mode_t;

/**
 * \brief SPI Bit Order
 */
typedef enum cm_spi_bit_order {
    CM_SPI_BIT_ORDER_MSB_FIRST = 0,
    CM_SPI_BIT_ORDER_LSB_FIRST = 1
} cm_spi_bit_order_t;

/** \brief SPI driver */
typedef struct cm_spi_ops {
    int (*pfn_trans)(void*          p_arg,
                     const uint8_t* p_sbuf,
                     uint16_t       slen,
                     uint8_t*       p_rbuf,
                     uint16_t       rlen);
    int (*pfn_config)(void*              p_arg,
                      cm_spi_mode_t      mode,
                      cm_spi_bit_order_t order,
                      uint32_t           speed);
    int (*pfn_get_config)(void*     p_arg,
                          uint8_t*  p_mode,
                          uint8_t*  order,
                          uint32_t* p_speed);
    /* 两项必须同有或同无；本平台原生CS与abort不取SPI/Flash锁。
     * abort只封驱动，不保证旧调用返回、RAM借用退役或介质完成。 */
    int (*pfn_cs)(void* p_arg, int pin, uint8_t value);
    int (*pfn_abort)(void* p_arg);
} cm_spi_ops_t;

/** \brief SPI bus define */
typedef struct cm_spi {
    cm_obj_t            obj;
    const cm_spi_ops_t* p_ops;
    void*               p_arg;
    uint8_t             dummy;
    uint8_t             mode;
    uint8_t             order;
    uint32_t            speed;
    void*               p_lock;
    void*               last_config;
} cm_spi_t;

/**
 * \brief Register a SPI bus
 * \param[in] p_dev  : Pointer to the SPI bus
 * \param[in] name   : SPI bus name
 * \param[in] p_ops  : SPI driver interface
 * \param[in] p_arg  : SPI driver arg
 * \return 0 Register OK
 */
int cm_spi_register(cm_spi_t*           p_dev,
                    const char*         name,
                    const cm_spi_ops_t* p_ops,
                    void*               p_arg);

/** \brief 到期重启撤回原生SPI提供者，不取旧bus/Flash锁，不改变锁owner。
 * \param[in,out] p_dev 已注册且App期驻留的总线；只能任务上下文调用。
 * \return 0或原生错误；无成对能力返回-1且零硬件动作。
 * 原调用仍借RAM至实际返回，不将该结果当作器件内部完成或可恢复stop。
 */
int cm_spi_abort(cm_spi_t* p_dev);

/**
 * \brief Find a bus by name
 * \param[in] name : SPI bus name
 * \return Pointer to the SPI bus
 */
cm_spi_t* cm_spi_find(const char* name);

/**
 * \brief Lock the SPI bus
 * \param[in] p_dev : Pointer to the SPI bus
 * \return None
 */
void cm_spi_lock(cm_spi_t* p_dev);

/**
 * \brief UnLock the SPI bus
 * \param[in] p_dev : Pointer to the SPI bus
 * \return None
 */
void cm_spi_unlock(cm_spi_t* p_dev);

/**
 * \brief Configure the SPI bus
 * \param[in] p_dev : Pointer to the SPI bus
 * \param[in] order : SPI bit order mode
 * \param[in] mode  : SPI mode
 * \param[in] speed : SPI speed
 * \param[in] owner : Who configure
 * \return 0 Configure OK
 */
int cm_spi_config(cm_spi_t*          p_dev,
                  cm_spi_mode_t      mode,
                  cm_spi_bit_order_t order,
                  uint32_t           speed,
                  void*              owner);

/**
 * \brief SPI send data to SPI bus
 * \param[in] p_dev : Pointer to the SPI bus
 * \param[in] p_data: Pointer to the data buffer to be send
 * \param[in] size  : Data size
 * \return 0 Send OK
 */
int cm_spi_send(cm_spi_t* p_dev, const void* p_data, uint16_t size);

/**
 * \brief Receive the data from SPI bus
 * \param[in] p_dev : Pointer to the SPI bus
 * \param[in] p_buf : Pointer to the data buffer to be receive
 * \param[in] size  : Buffer size
 * \return 0 Receive OK
 */
int cm_spi_recv(cm_spi_t* p_dev, void* p_buf, uint16_t size);

/**
 * \brief Send data to bus and then receive data from bus
 * \param[in] p_dev  : Pointer to the SPI bus
 * \param[in] p_sbuf : Pointer to the send data buffer
 * \param[in] slen   : Send data size
 * \param[in] p_rbuf : Pointer to the receive buffer
 * \param[in] rlen   : Receive buffer size
 * \return 0 Send and receive OK
 */
int cm_spi_send_recv(cm_spi_t*   p_dev,
                     const void* p_sbuf,
                     uint16_t    slen,
                     void*       p_rbuf,
                     uint16_t    rlen);

#endif //__CM_SPI_H_
