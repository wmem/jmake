/**
 * \file cm_dev_gpio.h
 *
 * \brief Device GPIO interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_DEV_GPIO_H_
#define __CM_DEV_GPIO_H_

#include "cm_dev.h"

/** \brief GPIO device */
typedef struct cm_dev_gpio {
    cm_dev_t  parent;
    cm_dev_t* p_low_dev;
    int       pin;
    uint32_t  valid_level;
} cm_dev_gpio_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Register a device by gpio operation
 * \param[in] p_dev       : Pointer to device
 * \param[in] src_name    : Source device name
 * \param[in] new_name    : New device name
 * \param[in] pin         : IO pin
 * \param[in] flags       : Initialize io flags
 * \param[in] valid_level : Valid level for io send
* \return 0 Register OK
*/
int cm_dev_gpio_init(cm_dev_gpio_t* p_dev,
                     const char*    src_name,
                     const char*    new_name,
                     int            pin,
                     uint32_t       flags,
                     uint8_t        valid_level);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_DEV_GPIO_H_

//end file
