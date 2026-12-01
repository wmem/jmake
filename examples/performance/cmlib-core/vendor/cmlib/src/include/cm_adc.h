/**
 * \file cm_adc.h
 *
 * \brief ADC interface
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_ADC_H_
#define __CM_ADC_H_

#include "cm_obj.h"
#include "cm_os.h"
/** \brief ADC driver interface */
typedef struct cm_adc_ops {
    /**
     * \brief Start channel configure
     * \param[in] p_arg   : Pointer to the ADC driver argument
     * \param[in] channel : Channel
     * \return 0 Start channel OK
     */
    int (*pfn_start_chan)(void* p_arg, uint16_t channel);

    /**
     * \brief Start channel sample
     * \param[in] p_arg   : Pointer to the ADC driver argument
     * \param[in] channel : Channel
     * \return 0 Start Sample OK
     */
    int (*pfn_start_sample)(void* p_arg, uint16_t channel);

    /**
     * \brief Stop channel
     * \param[in] p_arg   : Pointer to the ADC driver argument
     * \param[in] channel : Channel
     * \return None
     */
    void (*pfn_stop_chan)(void* p_arg, uint16_t channel);
} cm_adc_ops_t;

/** \brief ADC device memory */
typedef struct cm_adc_dev {
    cm_obj_t            obj;   /**< \brief Object */
    const cm_adc_ops_t* p_ops; /**< \brief Pointer to driver interface */
    void*               p_arg; /**< \brief Pointer to driver arg */

    void*        p_lock; /**< \brief Pointer to lock */
    void*        p_sem;  /**< \brief Pointer to semaphore */
    cmos_timer_t timer;  /**< \brief Pointer to timer */

    uint16_t channel; /**< \brief ADC Sample channel */
    int16_t* p_buf16; /**< \brief Pointer to buffer16 */
    int32_t* p_buf32; /**< \brief Pointer to buffer32 */
    int      count;   /**< \brief Sample count */
    uint16_t has;     /**< \brief Has sample count */
    uint16_t period;  /**< \brief Sample period */
    uint8_t  mode;    /**< \brief Sample mode */
    int8_t   result;  /**< \brief ADC Sample result */
} cm_adc_dev_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Register a ADC device
 * \param[in] p_dev : Pointer to ADC device
 * \param[in] name  : ADC device name
 * \param[in] p_ops : Pointer to driver interface
 * \param[in] p_arg : Pointer to driver arg
 * \return 0 Register OK
 */
int cm_adc_register(cm_adc_dev_t*       p_dev,
                    const char*         name,
                    const cm_adc_ops_t* p_ops,
                    void*               p_arg);

/**
 * \brief Find a ADC device by name
 * \param[in] name : ADC device name
 * \return !NULL Pointer to the ADC device
 */
cm_adc_dev_t* cm_adc_find(const char* name);

/**
 * \brief Lock the ADC operate
 * \param[in] p_dev : Pointer to ADC device
 * \return None
 */
void cm_adc_lock(cm_adc_dev_t* p_adc);

/**
 * \brief UNlock the ADC operate
 * \param[in] p_dev : Pointer to ADC device
 * \return None
 */
void cm_adc_unlock(cm_adc_dev_t* p_adc);

/**
 * \brief Start a ADC sample request
 * \param[in] p_dev   : Pointer to ADC device
 * \param[in] channel : Channel
 * \param[in] p_data  : Pointer to data for save convert result
 * \retval  0 Convert OK
 * \retval -1 Start convert failed
 */
int cm_adc_request(cm_adc_dev_t* p_dev, uint16_t channel, int32_t* p_data);

/**
 * \brief Start a ADC sample request for average
 * \param[in] p_dev     : Pointer to ADC device
 * \param[in] channel   : Channel
 * \param[in] count     : Convert count
 * \param[in] period_ms : Convert period
 * \param[in] p_buf     :  Pointer to data for save convert result
 * \retval  0 Convert OK
 * \retval -1 Start convert failed
 */
int cm_adc_request_average(cm_adc_dev_t* p_dev,
                           uint16_t      channel,
                           uint16_t      count,
                           uint16_t      period_ms,
                           int32_t*      p_data);

/**
 * \brief Start a ADC sample request for minimum
 * \param[in] p_dev     : Pointer to ADC device
 * \param[in] channel   : Channel
 * \param[in] count     : Convert count
 * \param[in] period_ms : Convert period
 * \param[out] p_data   : Pointer to data for save convert result
 * \retval  0 Convert OK
 * \retval -1 Start convert failed
 */
int cm_adc_request_min(cm_adc_dev_t* p_dev,
                       uint16_t      channel,
                       uint16_t      count,
                       uint16_t      period_ms,
                       int32_t*      p_data);

/**
 * \brief Start a ADC sample request for maximum
 * \param[in] p_dev     : Pointer to ADC device
 * \param[in] channel   : Channel
 * \param[in] count     : Convert count
 * \param[in] period_ms : Convert period
 * \param[out] p_data   : Pointer to data for save convert result
 * \retval  0 Convert OK
 * \retval -1 Start convert failed
 */
int cm_adc_request_max(cm_adc_dev_t* p_dev,
                       uint16_t      channel,
                       uint16_t      count,
                       uint16_t      period_ms,
                       int32_t*      p_data);

/**
 * \brief Start a ADC buffer sample request
 * \param[in] p_dev     : Pointer to ADC device
 * \param[in] channel   : Channel
 * \param[in] p_buf     : Pointer to convert buffer
 * \param[in] count     : Convert count
 * \param[in] period_ms : Convert period
 * \retval  0 Convert OK
 * \retval -1 Start convert failed
 */
int cm_adc_request16(cm_adc_dev_t* p_dev,
                     uint16_t      channel,
                     int16_t*      p_buf,
                     uint16_t      count,
                     uint16_t      period_ms);

/**
 * \brief Start a ADC buffer sample request
 * \param[in] p_dev     : Pointer to ADC device
 * \param[in] channel   : Channel
 * \param[in] p_buf     : Pointer to convert buffer
 * \param[in] count     : Convert count
 * \param[in] period_ms : Convert period
 * \retval  0 Convert OK
 * \retval -1 Start convert failed
 */
int cm_adc_request32(cm_adc_dev_t* p_dev,
                     uint16_t      channel,
                     int32_t*      p_buf,
                     uint16_t      count,
                     uint16_t      period_ms);

/**
 * \brief Convert complete for driver interface
 * \param[in] p_dev : Pointer to ADC device
 * \param[in] value : Sample data
 * \return None
 */
void cm_adc_complete(cm_adc_dev_t* p_dev, int32_t val);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_ADC_H_
