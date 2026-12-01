/**
 * \file cm_pdev_gpio.h
 *
 * \brief GPIO power device.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_PDEV_GPIO_H_
#define __CM_PDEV_GPIO_H_

#include "cm_pdev.h"

/** \brief GPIO power device info */
typedef struct cm_pdev_gpio_info {
    const char* name;
    int         pin;
    uint32_t    on_flags;
    uint32_t    off_flags;
    uint32_t    on_delay;
    uint32_t    off_delay;
} cm_pdev_gpio_info_t;

/** \brief GPIO power device memory */
typedef struct cm_pdev_gpio {
    cm_pdev_t parent;
    int       pin;
    uint32_t  on_flags;
    uint32_t  off_flags;
    uint32_t  on_delay;
    uint32_t  off_delay;
} cm_pdev_gpio_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief GPIO power device configure
 * \param[in] p_dev     : Pointer GPIO power device memory
 * \param[in] name      : Power device name
 * \param[in] pin       : Pin configure
 * \param[in] on_flags  : Pin on configure
 * \param[in] off_flags : Pin off configure
 * \return 0 Initialize OK
 */
int cm_pdev_gpio_init(cm_pdev_gpio_t* p_dev,
                      const char*     name,
                      int             pin,
                      uint32_t        on_flags,
                      uint32_t        off_flags);

/**
 * \brief GPIO power device configure
 * \param[in] p_dev     : Pointer GPIO power device memory
 * \param[in] p_info    : Pointer to the device info
 * \return 0 Initialize OK
 */
int cm_pdev_gpio_init2(cm_pdev_gpio_t*            p_dev,
                       const cm_pdev_gpio_info_t* p_info);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_PDEV_GPIO_H_
