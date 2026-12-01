/**
* \file cprint.h
*
* \brief Client print interface.
*
* 1. define "CPRINT_ENABLE" Enable the CPRINT_X(...) or CPRINT(...) or cprint(...) output
* 2. usage:
*      common define:
*          #define CPRINT_CFG_CLIENT_SETUP
*          #include "cprint.h"
*          CPRINT_DECL(module_name);
*      or
*          #define CPRINT_CFG_CLIENT_SETUP
*          #include "cprint.h"
*          CPRINT_DECL_SHOW(module_name,1,1,1,0);
*
*      output log:
*          CPRINT_E(...)
*          CPRINT_W(...)
*          CPRINT_I(...)
*          CPRINT_D(...)
*      or use blow for no prefix :
*          CPRINT(...)
*          cprint(...)
* \internal
* \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
* \endinternal
*/

#ifndef __CPRINT_H_
#define __CPRINT_H_

#include "stdarg.h"
#include "cm_list.h"
#include "cm_export.h"

//------------------------------------------------------------------------------
// Structure define
//------------------------------------------------------------------------------

/** \brief Print level define */
typedef enum cprint_level {
    CPRINT_LEVEL_ERR   = 0,
    CPRINT_LEVEL_WARN  = 1,
    CPRINT_LEVEL_INFO  = 2,
    CPRINT_LEVEL_DEBUG = 3,
    CPRINT_LEVEL_MAX   = 4,
} cprint_level_t;

/** \brief Print client define */
typedef struct client_print {
    const char* name;
    uint8_t     obj_or;
    uint8_t     out[CPRINT_LEVEL_MAX];
} client_print_t;

/** \brief Default client to print info when no define client */
extern client_print_t g_default_cprint;

/** \brief Print object define */
typedef struct cprint_obj {
    cm_list_t    node;
    const char*  name;
    uint8_t      out[CPRINT_LEVEL_MAX];
} cprint_obj_t;

//------------------------------------------------------------------------------
// Print client define
//------------------------------------------------------------------------------
#if (defined CPRINT_ENABLE && defined CPRINT_CFG_CLIENT_SETUP)
#define CPRINT_DECL_SHOW(_name, error, warn, info, debug) \
    static CM_EXPORT_DATA_DEF(client_print_t, \
                              __print_client, \
                              cprint, \
                              data) = { \
        .name   = #_name, \
        .obj_or = 1, \
        .out    = {error, warn, info, debug}, \
    };
#define CPRINT_DECL(name) CPRINT_DECL_SHOW(name, 1, 1, 1, 0)
#else
#define CPRINT_DECL_SHOW(...)
#define CPRINT_DECL(...)
#endif // CPRINT_ENABLE && CPRINT_CFG_CLIENT_SETUP

#ifdef CPRINT_CFG_CLIENT_SETUP
#define __CLIENT __print_client
#else
#define __CLIENT g_default_cprint
#endif //CPRINT_CFG_CLIENT_SETUP

//------------------------------------------------------------------------------
// Module print interface
//------------------------------------------------------------------------------
#ifdef CPRINT_ENABLE

#define CPRINT_LEVEL(level, fmt, arg...) \
    if (__CLIENT.out[level]) { \
        cprint_action(&__CLIENT, level, fmt, ##arg);\
    }

#define CPRINT_MEM(addr, size, fmt, arg...) \
    if (__CLIENT.out[CPRINT_LEVEL_DEBUG]) { \
        cprint_memory(&__CLIENT, CPRINT_LEVEL_DEBUG, (void*)addr, size, fmt, ##arg); \
    }

#define CPRINT(fmt, arg...)   cprint(fmt, ##arg)
#define CPRINT_D(fmt, arg...) CPRINT_LEVEL(CPRINT_LEVEL_DEBUG, fmt, ##arg)
#define CPRINT_I(fmt, arg...) CPRINT_LEVEL(CPRINT_LEVEL_INFO, fmt, ##arg)
#define CPRINT_W(fmt, arg...) CPRINT_LEVEL(CPRINT_LEVEL_WARN, fmt, ##arg)
#define CPRINT_E(fmt, arg...) CPRINT_LEVEL(CPRINT_LEVEL_ERR, fmt, ##arg)

#else
#define CPRINT(fmt, arg...)
#define CPRINT_D(fmt, arg...)
#define CPRINT_I(fmt, arg...)
#define CPRINT_W(fmt, arg...)
#define CPRINT_E(fmt, arg...)
#define CPRINT_MEM(addr, size, fmt, arg...)
#endif


//------------------------------------------------------------------------------
// Object print interface
//------------------------------------------------------------------------------
#ifdef CPRINT_ENABLE

// Object print enable
// mode == OR  ? (mod_out || obj_out)
// mode == AND ? (mod_out && obj_out)
//   --> (mod_out & obj_out) | (mode_or & (mod_out ^ obj_out));
#define CPRINT_OBJ_ENABLE(p_dev, level) \
    ({ \
        uint8_t mod_out = __CLIENT.out[level]; \
        uint8_t obj_out = (p_dev)->cprint.out[level]; \
        uint8_t mode_or = __CLIENT.obj_or; \
        uint8_t enable  = (mod_out & obj_out) | (mode_or & (mod_out ^ obj_out)); \
        enable; \
    })

// Object print level
#define CPRINT_OBJ(p_dev, level, fmt, arg...) \
    if (CPRINT_OBJ_ENABLE(p_dev, level)) { \
        cprint_action(&__CLIENT, level, "%s " fmt, (p_dev)->cprint.name, ##arg); \
    }

#define CPRINT_OE(p_dev, fmt, arg...) CPRINT_OBJ(p_dev, CPRINT_LEVEL_ERR, fmt, ##arg)
#define CPRINT_OW(p_dev, fmt, arg...) CPRINT_OBJ(p_dev, CPRINT_LEVEL_WARN, fmt, ##arg)
#define CPRINT_OI(p_dev, fmt, arg...) CPRINT_OBJ(p_dev, CPRINT_LEVEL_INFO, fmt, ##arg)
#define CPRINT_OD(p_dev, fmt, arg...) CPRINT_OBJ(p_dev, CPRINT_LEVEL_DEBUG, fmt, ##arg)

/** \brief Print data */
#define CPRINT_MEM_OBJ(p_dev, addr, size, fmt, arg...) \
    if (CPRINT_OBJ_ENABLE(p_dev, CPRINT_LEVEL_DEBUG)) { \
        cprint_memory(&__CLIENT,\
                      CPRINT_LEVEL_DEBUG, \
                      (void*)addr, \
                      size, \
                      "%s " fmt, \
                      (p_dev)->cprint.name, \
                      ##arg); \
    }

#define CPRINT_OBJ_ADD(p_dev, name) cprint_obj_add(&(p_dev)->cprint, name)
#define CPRINT_OBJ_REMOVE(p_dev)    cprint_obj_remove(&(p_dev)->cprint)

#else //CPRINT_ENABLE

#define CPRINT_OE(p_dev, fmt, arg...)
#define CPRINT_OW(p_dev, fmt, arg...)
#define CPRINT_OI(p_dev, fmt, arg...)
#define CPRINT_OD(p_dev, fmt, arg...)
#define CPRINT_MEM_OBJ(p_dev, addr, size, fmt, arg...)
#define CPRINT_OBJ_ADD(p_dev, name)
#define CPRINT_OBJ_REMOVE(p_dev)

#endif //CPRINT_ENABLE

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

//------------------------------------------------------------------------------
// Init
//------------------------------------------------------------------------------
/**
* \brief Cprint Write data interface
* \param[in] p_buf : Pointer to the data buffer
* \param[in] size  : Data size
* \return None
*/
typedef int (*cprint_write_t)(void* p_arg, const uint8_t* p_buf, uint32_t size);

/**
 * \brief cprint buffer initialize
 * \param[in] p_buf : Pointer to the format buffer
 * \param[in] size  : Buffer size
 * \return 0 Initialize OK
 */
int cprint_buf_init(void* p_buf, uint16_t size);

/**
 * \brief Configure the mutex
 * \param[in] p_mutex  : Pointer to the mutex
 * \return None
 */
void cprint_mutex_cfg(void* p_mutex);

/**
 * \brief Set print write interface
 * \param[in] pfn_write : Callback to write
 * \param[in] p_arg     : Callback argument
 * \return None
 */
void cprint_write_cfg(cprint_write_t pfn_write, void* p_arg);

/**
 * \brief Set the print write device
 * \param[in] name : Device name
 * \return 0 configure ok
 */
int cprint_write_dev_cfg(const char* name);

//------------------------------------------------------------------------------
// Object interface
//------------------------------------------------------------------------------
/**
 * \brief Add module print object
 * \param[in] p_obj : Pointer to print object
 * \param[in] name  : Object name
 */
 void cprint_obj_add(cprint_obj_t* p_obj, const char* name);

 /**
  * \brief Remove module print object
  * \param[in] p_obj : Pointer to print object
  */
 void cprint_obj_remove(cprint_obj_t* p_obj);

//------------------------------------------------------------------------------
// Print interface
//------------------------------------------------------------------------------

/**
 * \brief Write data by print write interface(always on)
 * \param[in] p_buf : Print to buffer will be send
 * \param[in] size  : Buffer data size
 * \return None
 */
void cprint_write(const char* p_buf, uint32_t size);

/**
 * \brief Print vs interface(always on)
 * \param[in] format : Print format
 * \param[in] args   : args
 * \return None
 */
int cprint_vs(const char* format, va_list args);

/**
 * \brief print interface anyway(always on)
 * \param[in] format : Print format
 * \return None
 */
int cprint_always(const char* format, ...);

/**
 * \brief Print interface(g_print_ctr_en == 1)
 * \param[in] format : Print format
 * \return None
 */
int cprint(const char* format, ...);

/**
 * \brief Print info action(g_print_ctr_en == 1)
 * \param[in] p_client : Pointer to the print client
 * \param[in] level    : Print level
 * \param[in] format   : Print format
 * \return None
 */
void cprint_action(client_print_t* p_client,
                   uint8_t         level,
                   const char*     format,
                   ...);

/**
 * \brief Print the memory data info(g_print_ctr_en == 1)
 * \param[in] p_client : Pointer to the client
 * \param[in] level    : Print level
 * \param[in] p_data   : Pointer to the data
 * \param[in] size     : Data size
 * \param[in] format   : format
 * \return None
 */
void cprint_memory(client_print_t* p_client,
                   uint8_t         level,
                   const void*     p_data,
                   uint32_t        size,
                   const char*     format,
                   ...);



//------------------------------------------------------------------------------
// Common control interface
//------------------------------------------------------------------------------

/**
 * \brief Set global print enable
 * \param[in] en : Global print enable
 *      \arg 0 : Disable
 *      \arg 1 : Enable
 * \return None
 */
void cprint_global_enable_set(uint8_t en);

/**
 * \brief Set is out level info
 * \param[in] en : Is out level info
 *      \arg 0 : Disable
 *      \arg 1 : Enable
 * \return 0 set ok
 */
int cprint_out_level_set(uint8_t en);

/**
 * \brief Set is out time info
 * \param[in] en : Is out time info
 *      \arg 0 : Disable
 *      \arg 1 : Enable
 * \return 0 set ok
 */
int cprint_out_time_set(uint8_t en);

/**
 * \brief Set is out name info
 * \param[in] en : Is out client name
 *      \arg 0 : Disable
 *      \arg 1 : Enable
 * \return 0 set ok
 */
int cprint_out_name_set(uint8_t en);

/**
 * \brief Set the level type
 * \param[in] type : witch type to output level
 *      \arg 0 : string show the level
 *      \arg 1 : color show the level(terminal should enable)
 * \return 0 set ok
 */
int cprint_level_type_set(uint8_t type);

//------------------------------------------------------------------------------
// Module control interface
//------------------------------------------------------------------------------
/**
 * \brief Set the client level enable or disable
 * \param[in] name  : Client name
 * \param[in] level : Client level
 * \param[in] enable : Enable or disable
 *      \arg 0 : Disable
 *      \arg 1 : Enable
 * \return 0 set ok
 */
int cprint_enable_set(const char* name, uint8_t level, uint8_t enable);

/**
 * \brief Set the client or and mode
 * \param[in] name  : Client name
 * \param[in] or    : OR or AND
 *      \arg 0 : OR
 *      \arg 1 : AND
 * \return 0 set ok
 */
int cprint_or_and_set(const char* name, uint8_t or);

/**
 * \brief Set all the client level enable or disable
 * \param[in] level  : Level for operate
 * \param[in] enable : Enable or disable
 *      \arg 0 : Disable
 *      \arg 1 : Enable
 * \return None
 */
void cprint_all_enable_set(uint8_t level, uint8_t enable);

/**
 * \brief Set all the client or and mode
 * \param[in] level: Level for operate
 * \param[in] or   : OR or AND
 *      \arg 0 : OR
 *      \arg 1 : AND
 * \return None
 */
void cprint_all_or_and_set(uint8_t or);

/**
 * \brief List client info
 * \param[in] pfn_print : Print callback
 * \return None
 */
void cprint_list_info(int (*pfn_print)(const char* format, ...));

//------------------------------------------------------------------------------
// Object control interface
//------------------------------------------------------------------------------
/**
 * \brief Set the client level enable or disable
 * \param[in] name  : Client name
 * \param[in] level : Client level
 * \param[in] enable : Enable or disable
 *      \arg 0 : Disable
 *      \arg 1 : Enable
 * \return 0 set ok
 */
int cprint_obj_enable_set(const char* name, uint8_t level, uint8_t enable);

/**
* \brief Set all the client level enable or disable
* \param[in] level  : Level for operate
* \param[in] enable : Enable or disable
*      \arg 0 : Disable
*      \arg 1 : Enable
* \return None
*/
void cprint_all_obj_enable_set(uint8_t level, uint8_t enable);

/**
 * \brief List client object info
 * \param[in] pfn_print : Print callback
 * \return None
 */
void cprint_obj_list_info(int (*pfn_print)(const char* format, ...));

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CPRINT_H_
