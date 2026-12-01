/**
 * \file cm_init.h
 *
 * \brief Initialize module interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_INIT_H_
#define __CM_INIT_H_

#include "cm_def.h"
#include "cm_export.h"

/** \brief Init define */
typedef struct cm_init {
    uint8_t*    p_init;
    const char* name;
    int         (*pfn_init)(void);
} cm_init_t;

/** \brief Init depend define */
typedef struct cm_init_depend {
    const cm_init_t*        p_this;
    const cm_init_t* const* p_depend;
    uint32_t                count;
} cm_init_depend_t;

/** \brief Define depend */
#define CM_INIT_EXTERN(...) extern const cm_init_t __VA_ARGS__;

/** \brief Define depend */
#define CM_INIT_DEPEND(_name, depend1, ...) \
    static const cm_init_t* const depend_##_name[] = {depend1, __VA_ARGS__}; \
    const CM_EXPORT_VAR(cm_init_depend_t, depend_info_##_name, initd) = { \
        &_name, \
        depend_##_name, \
        CM_ARRAY_COUNT(depend_##_name)};

/** \brief Init define */
#define CM_INIT_DEF(num, _name, _pfn_init) \
    static uint8_t g_init_##_name                    = 0; \
    const CM_EXPORT_VAR(cm_init_t, _name, init, num) = {&g_init_##_name, \
                                                        #_name, \
                                                        _pfn_init};

/** \brief No dependent */
#define CM_EXPORT_INIT_0(name, fn) CM_INIT_DEF(0, name, fn)

/** \brief Dependent 0 */
#define CM_EXPORT_INIT_1(name, fn) CM_INIT_DEF(1, name, fn)

/** \brief Dependent 1 */
#define CM_EXPORT_INIT_2(name, fn) CM_INIT_DEF(2, name, fn)

/** \brief Dependent 2 */
#define CM_EXPORT_INIT_3(name, fn) CM_INIT_DEF(3, name, fn)

/** \brief Dependent 4 */
#define CM_EXPORT_INIT_4(name, fn) CM_INIT_DEF(4, name, fn)

/** \brief Dependent 5 */
#define CM_EXPORT_INIT_5(name, fn) CM_INIT_DEF(5, name, fn)

/** \brief Dependent 6 */
#define CM_EXPORT_INIT_6(name, fn) CM_INIT_DEF(6, name, fn)

/** \brief Dependent 7 */
#define CM_EXPORT_INIT_7(name, fn) CM_INIT_DEF(7, name, fn)

/** \brief Dependent 8 */
#define CM_EXPORT_INIT_8(name, fn) CM_INIT_DEF(8, name, fn)

/** \brief Dependent 9 */
#define CM_EXPORT_INIT_9(name, fn) CM_INIT_DEF(9, name, fn)

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/** \brief Run init process */
void cm_init_run(int (*pfn_print)(const char* format, ...));

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_INIT_H_
