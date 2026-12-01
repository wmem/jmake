/**
 * \file cm_pdev.h
 *
 * \brief Power device interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_PDEV_H_
#define __CM_PDEV_H_

#include "cm_obj.h"
#include "cm_export.h"

/** \brief Power device attach on */
typedef struct cm_pdev_attach {
    const char*      pdev_name;
    const char**     attach_list;
    struct cm_pdev** pp_dev_list;
    uint16_t         count;
} cm_pdev_attach_t;

/** \brief Relation object for power device */
typedef struct cm_pdev_relation {
    const char* name;
    void*       p_mem;
    const char* pdev_name;
} cm_pdev_relation_t;

/** \brief Interface of power device */
typedef struct cm_pdev_ops {
    int (*pfn_on)(void* p_arg);
    int (*pfn_off)(void* p_arg);
} cm_pdev_ops_t;

/** \brief Power device define */
typedef struct cm_pdev {
    cm_obj_t                obj;
    const cm_pdev_ops_t*    p_ops;
    void*                   p_arg;
    const cm_pdev_attach_t* attach_on;
    const cm_pdev_attach_t* attach_off;
    uint8_t                 attached;

    uint8_t state;
} cm_pdev_t;

/** \brief Define power device attach on */
#define CM_PDEV_ATTACH_ON(name, ...) \
    static const char* __pdev_on_##name[] = { \
        __VA_ARGS__, \
    }; \
    static cm_pdev_t* \
        __pdev_buffer_on_##name[CM_ARRAY_COUNT(__pdev_on_##name)]; \
    const CM_EXPORT_VAR(cm_pdev_attach_t, name, pdev_attach_on) = { \
        #name, \
        __pdev_on_##name, \
        __pdev_buffer_on_##name, \
        CM_ARRAY_COUNT(__pdev_on_##name), \
    };

/** \brief Define power device attach off */
#define CM_PDEV_ATTACH_OFF(name, ...) \
    static const char* __pdev_off_##name[] = { \
        __VA_ARGS__, \
    }; \
    static cm_pdev_t* \
        __pdev_buffer_off_##name[CM_ARRAY_COUNT(__pdev_off_##name)]; \
    const CM_EXPORT_VAR(cm_pdev_attach_t, name, pdev_attach_off) = { \
        #name, \
        __pdev_off_##name, \
        __pdev_buffer_off_##name, \
        CM_ARRAY_COUNT(__pdev_off_##name), \
    };

/** \brief Define power device attach off */
#define CM_PDEV_RELATION_DEF(addr, name, pdev_name) \
    const CM_EXPORT_VAR(cm_pdev_relation_t, \
                        name, \
                        pdev_relation) = {#name, (void*)(addr), pdev_name};

/** \brief device should be power down When will into low power mode */
typedef struct cm_pdev_low_power {
    const char* name;
    cm_pdev_t*  p_dev;
} cm_pdev_low_power_t;

/** \brief Define power device attach off */
#define CM_PDEV_LOWPOWER(name) \
    CM_EXPORT_VAR(cm_pdev_low_power_t, name, pdev_lowpower) = {#name, CM_NULL};

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Register power device
 * \param[in] p_dev : Pointer to power device memory
 * \param[in] name  : Name of power device
 * \param[in] p_ops : Driver interface
 * \param[in] p_arg : Interface argument
 * \return 0 Register OK
 */
int cm_pdev_register(cm_pdev_t*           p_dev,
                     const char*          name,
                     const cm_pdev_ops_t* p_ops,
                     void*                p_arg);

/**
 * \brief Register virtual power device
 * \param[in] p_dev : Pointer to power device memory
 * \param[in] name  : Name of power device
 * \return 0 Register OK
 */
int cm_pdev_register_virtual(cm_pdev_t* p_dev, const char* name);

/**
 * \brief Find power device
 * \param[in] name  : Name of power device
 * \return Pointer to Power device, if NULL, device is not find.
 */
cm_pdev_t* cm_pdev_find(const char* name);

/**
 * \brief Find object relation by address
 * \param[in] p_mem : Object memory address
 * \return Pointer to Power device, if NULL, device is find.
 */
cm_pdev_t* cm_pdev_relation_find(void* p_mem);

/**
 * \brief Power on the device
 * \param[in] p_dev : Pointer to power device memory
 * \return 0 Power on OK
 * */
int cm_pdev_on(cm_pdev_t* p_dev);

/**
 * \brief PowerDown device
 * \param[in] p_dev : Pointer to power device memory
 * \return None
 */
void cm_pdev_off(cm_pdev_t* p_dev);

/**
 * \brief Get power device state
 * \param[in] p_dev : Pointer to power device memory
 * \retval 1 : On
 * \retval 0 : Off
 */
uint8_t cm_pdev_state(cm_pdev_t* p_dev);

/**
 * \brief Power down the device into low power
 * \param[in] None
 * \return None
 */
void cm_pdev_lowpower_off(void);

/**
 * \brief Print all the power device
 * \param[in] pfn_print : Callback to print
 * \return None
 */
void cm_pdev_print(int (*pfn_print)(const char* format, ...));

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_PDEV_H_
