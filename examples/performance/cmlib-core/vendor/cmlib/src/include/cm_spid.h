/**
 * \file cm_spid.h
 *
 * \brief SPI device interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_SPID_H_
#define __CM_SPID_H_

#include "cm_spi.h"

/** \brief SPI device info */
typedef struct cm_spi_device_info {
    const char*        bus_name;
    int                pin_cs;
    cm_spi_mode_t      mode;
    cm_spi_bit_order_t oder;
    uint32_t           speed;
    uint16_t           cs_delay_before;
    uint16_t           cs_delay_after;
} cm_spi_device_info_t;

/** \brief SPI device memory */
typedef struct cm_spi_device {
    cm_obj_t                    obj;
    uint8_t                     hold; /* Internal: 0 free, 1 held, 2 failed hold. */
    cm_spi_t*                   p_bus;
    const cm_spi_device_info_t* p_info;
    uint32_t                    requested_speed; /* 运行时请求值，初值取info。 */
} cm_spi_device_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Register a SPI device
 * \param[in] p_dev  : Pointer to the SPI device
 * \param[in] p_info : Pointer to the SPI device configure info
 * \param[in] name   : SPI device name
 * \return 0 Register OK
 */
int cm_spid_register(cm_spi_device_t*            p_dev,
                     const char*                 name,
                     const cm_spi_device_info_t* p_info);

/**
 * \brief Find a SPI device by name
 * \param[in] name : SPI device name
 * \return Pointer to the SPI device
 */
cm_spi_device_t* cm_spid_find(const char* name);

/* 在线程中、CS未保持时配置速率。总线锁保护配置；失败保留原请求值。
 * 实际分频由bus->speed反馈，允许小于请求值。上层须先完成未决协议事务。 */
int cm_spid_set_speed(cm_spi_device_t* p_dev, uint32_t speed);

/**
 * \brief Hold the SPI device
 * \param[in] p_dev : Pointer to the SPI device
 * \note Compatibility wrapper; use cm_spid_hold_checked() to observe errors.
 * \return None
 */
void cm_spid_hold(cm_spi_device_t* p_dev);

/**
 * \brief Hold the bus and assert CS, with error reporting.
 * \return 0 on success, otherwise the mutex/configuration/CS error.
 * \note A failed hold blocks transfers until release or a successful hold retry.
 *       Repeated successful holds do not recursively lock. On transfer errors in
 *       a held transaction, the caller must still call cm_spid_release().
 */
int cm_spid_hold_checked(cm_spi_device_t* p_dev);

/**
 * \brief release the SPI device
 * \param[in] p_dev : Pointer to the SPI device
 * \return None
 */
void cm_spid_release(cm_spi_device_t* p_dev);

/**
 * \brief Configure the SPI device dummy
 * \param[in] p_dev : Pointer to the SPI device
 * \param[in] dummy : Dummy data when there as no data to send
 * \return None
 */
void cm_spid_dummy_cfg(cm_spi_device_t* p_dev, uint8_t dummy);

/**
 * \brief SPI send data to SPI device
 * \param[in] p_dev : Pointer to the SPI device
 * \param[in] p_data: Pointer to the data buffer to be send
 * \param[in] size  : Data size
 * \return 0 on success; otherwise configuration or transfer error
 */
int cm_spid_send(cm_spi_device_t* p_dev, const void* p_data, uint16_t size);

/**
 * \brief Receive the data from SPI device
 * \param[in] p_dev : Pointer to the SPI device
 * \param[in] p_buf : Pointer to the data buffer to be receive
 * \param[in] size  : Buffer size
 * \return 0 on success; otherwise configuration or transfer error
 */
int cm_spid_recv(cm_spi_device_t* p_dev, void* p_buf, uint16_t size);

/**
 * \brief Receive byte data
 * \param[in] p_dev : Pointer to the SPI device
 * \return Receive data, or zero on failure (ambiguous with a received zero).
 * \note Use cm_spid_recv() when an error status is required.
 */
uint8_t cm_spid_recv_byte(cm_spi_device_t* p_dev);

/**
 * \brief Send data to device and then receive data from device
 * \param[in] p_dev  : Pointer to the SPI device
 * \param[in] p_sbuf : Pointer to the send data buffer
 * \param[in] slen   : Send data size
 * \param[in] p_rbuf : Pointer to the receive buffer
 * \param[in] rlen   : Receive buffer size
 * \return 0 on success; the second transfer is not attempted after an error
 */
int cm_spid_send_recv(cm_spi_device_t* p_dev,
                      const void*      p_sbuf,
                      uint16_t         slen,
                      void*            p_rbuf,
                      uint16_t         rlen);

/**
 * \brief Send data to device and then send data to device again
 * \param[in] p_dev  : Pointer to the SPI device
 * \param[in] p_buf0 : Pointer to the send data buffer
 * \param[in] len0   : Send data size0
 * \param[in] p_buf1 : Pointer to the send data buffer
 * \param[in] len1   : Send data size1
 * \return 0 on success; otherwise configuration or transfer error
 */
int cm_spid_send_send(cm_spi_device_t* p_dev,
                      const void*      p_buf0,
                      uint16_t         len0,
                      const void*      p_buf1,
                      uint16_t         len1);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_SPID_H_
