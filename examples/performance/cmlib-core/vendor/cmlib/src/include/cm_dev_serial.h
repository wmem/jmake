/**
 * \file cm_device_serial.h
 *
 * \brief Serial device interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_DEV_SERIAL_H_
#define __CM_DEV_SERIAL_H_

#include "cm_dev.h"

/** \brief Stop bit */
typedef enum cm_serial_stop_bit {
    CM_SERIAL_STOP_BIT_1 = 0,
    CM_SERIAL_STOP_BIT_2,
} cm_serial_stop_bit_t;

/** \brief parity check */
typedef enum cm_serial_parity {
    CM_SERIAL_PARITY_NONE = 0,
    CM_SERIAL_PARITY_ODD,
    CM_SERIAL_PARITY_EVEN,
} cm_serial_parity_t;

/** \brief Configure type */
typedef struct cm_serial_cfg {
    uint32_t baudrate;
    uint8_t  parity;
    uint8_t  stop_bit;
} cm_serial_cfg_t;

/** \brief Default serial config */
#define CM_SERIAL_CFG_DEFAULT(baud) \
    { \
        .baudrate = baud, .parity = CM_SERIAL_PARITY_NONE, \
        .stop_bit = CM_SERIAL_STOP_BIT_1 \
    }

typedef enum cm_dev_ctr_serial {
    CM_DEV_CTL_SERIAL_PARAM = CM_DEV_CTL_RESERVER_START - 1,
} cm_dev_ctr_serial_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Configure the serial
 * \param[in] p_dev : Pointer to serial device
 * \param[in] p_cfg : Serial configure info
 * \return 0 Configure OK
 */
#define cm_serial_config(p_dev, p_cfg) \
    cm_dev_ctrl(p_dev, CM_DEV_CTL_SERIAL_PARAM, p_cfg)

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_DEV_SERIAL_H_

//end file
