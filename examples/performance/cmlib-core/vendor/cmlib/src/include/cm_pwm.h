/**
 * \file cm_pwm.h
 *
 * \brief PWM device interface
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_PWM_H_
#define __CM_PWM_H_

#include "cm_obj.h"

/** \brief PWM driver interface */
typedef struct cm_pwm_ops {
    /**
     * \brief Configure the period
     * \param[in] p_arg     : Driver argument
     * \param[in] on        : Is open power
     * \param[in] period_ns : PWM period
     * \return 0 Configure OK
     */
    int (*pfn_pwr_ctr)(void* p_arg, uint8_t on, uint32_t period_ns);

    /**
     * \brief Configure the channel
     * \param[in] p_arg   : Driver argument
     * \param[in] channel : Channel
     * \param[in] duty_dm : duty_dm(0-10000 > 0-100)
     * \return 0 Configure OK
     */
    int (*pfn_chan_set)(void* p_arg, int channel, uint16_t duty_dm);

    /**
     * \brief Enable or disable the channel output
     * \param[in] p_arg   : Driver argument
     * \param[in] channel : Channel
     * \param[in] enable  : 1 : enable, 0:disable
     * \return 0  Configure OK
     */
    int (*pfn_chan_ctr)(void* p_arg, int channel, uint8_t enable);
} cm_pwm_ops_t;

/** \brief PWM device */
typedef struct cm_pwm {
    cm_obj_t            obj;
    const cm_pwm_ops_t* p_ops;
    void*               p_arg;
} cm_pwm_t;

/**
 * \brief Register a PWM device
 * \param[in] p_dev : Pointer to the PWM device memory
 * \param[in] p_ops : Driver interface
 * \param[in] p_arg : Driver argument
 * \param[in] name  : PWM device name
 * \return 0 Register OK
 */
int cm_pwm_register(cm_pwm_t*           p_dev,
                    const cm_pwm_ops_t* p_ops,
                    void*               p_arg,
                    const char*         name);

/**
 * \brief Find a PWM device
 * \param[in] name : PWM device name
 * \return !NULL Pointer to the PWM device
 */
cm_pwm_t* cm_pwm_find(const char* name);

/**
 * \brief Power on PWM device
 * \param[in] p_dev     : Pointer to the PWM device memory
 * \param[in] period_ns : period
 * \return 0 Power on OK
 */
int cm_pwm_on(cm_pwm_t* p_dev, uint32_t period_ns);

/**
 * \brief Power down PWM device
 * \param[in] p_dev : Pointer to the PWM device memory
 * \return 0 Power down OK
 */
int cm_pwm_off(cm_pwm_t* p_dev);

/**
 * \brief Configure the channel
 * \param[in] p_dev  : Pointer to the PWM device memory
 * \param[in] chan   : Channel
 * \param[in] duty_dm: duty(0-10000)
 * \return 0 Configure OK
 */
int cm_pwm_chan_set(cm_pwm_t* p_dev, int chan, uint16_t duty_dm);

/**
 * \brief Enable the PWM device channel
 * \param[in] p_dev  : Pointer to the PWM device memory
 * \param[in] chan   : Channel
 * \return 0 Enable OK
 */
int cm_pwm_chan_enable(cm_pwm_t* p_dev, int chan);

/**
 * \brief Disable the PWM device channel
 * \param[in] p_dev  : Pointer to the PWM device memory
 * \param[in] chan   : Channel
 * \return 0 Disable OK
 */
int cm_pwm_chan_disable(cm_pwm_t* p_dev, int chan);

#endif //__CM_PWM_H_
