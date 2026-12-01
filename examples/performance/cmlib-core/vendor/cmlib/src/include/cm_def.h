/**
 * \file cm_def.h
 *
 * \brief Common define
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_DEF_H_
#define __CM_DEF_H_

#include "stdint.h"
#include "stddef.h"

/** \brief Define NULL pointer */
#ifndef CM_NULL
#define CM_NULL ((void*)0)
#endif

/** \brief Param unused */
#ifndef CM_UNUSED
#define CM_UNUSED(x) ((void)(x))
#endif

/** \brief MIN define */
#ifndef CM_MIN
#define CM_MIN(a, b) (((a) < (b)) ? (a) : (b))
#endif

/** \brief Max define */
#ifndef CM_MAX
#define CM_MAX(a, b) (((a) > (b)) ? (a) : (b))
#endif

/** \brief Array count get */
#ifndef CM_ARRAY_COUNT
#define CM_ARRAY_COUNT(array) (sizeof((array)) / sizeof((array)[0]))
#endif

/** \brief Size align up : CM_ALIGN_UP(5, 4) = 8 */
#ifndef CM_ALIGN_UP
#define CM_ALIGN_UP(size, align) (((size) + (align) - 1) & ~((align) - 1))
#endif

/** \brief Size align down : CM_ALIGN_DOWN(9, 4) = 8 */
#ifndef CM_ALIGN_DOWN
#define CM_ALIGN_DOWN(size, align) ((size) & ~((align) - 1))
#endif

/** \brief U32 target compare */
#ifndef CM_U32_OVER_TARGET
#define CM_U32_OVER_TARGET(cur, target) \
    ((uint32_t)(cur - target) < 0xFFFFFFFF / 2)
#endif

/** \brief U32 timeout define */
#ifndef CM_U32_TIMEOUT
#define CM_U32_TIMEOUT(start, cur, timeout) \
    ((uint32_t)(cur - (start + timeout)) < 0xFFFFFFFF / 2)
#endif

/** \brief Get struct pointer from element pointer */
#ifndef CM_GET_POINTER_FROM_ELE
#define CM_GET_POINTER_FROM_ELE(p_ele, type, member) \
    ((type*)((char*)(p_ele) - (unsigned long)(&((type*)0)->member)))
#endif

/** \brief Static assert */
#define CM_STATIC_ASSERT(exp, id) \
    typedef char _static_assertion_##id[(exp) ? 1 : -1]

/** \brief Assert define */
#ifndef CM_ASSERT
#define CM_ASSERT(exp) \
    if (!(exp)) { \
        cm_assert(#exp, __FUNCTION__, __LINE__); \
    }
#endif

/** \brief Unused function */
#define cm_unused_function(func) \
    void func##_() \
    { \
        cm_void_pfn_t pfn = (cm_void_pfn_t)func; \
        pfn(); \
    }

#if __has_attribute(__fallthrough__)
#define cm_fallthrough __attribute__((__fallthrough__))
#else
#define cm_fallthrough \
    do { \
    } while (0) /* fallthrough */
#endif

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/** \brief Common print interface define */
typedef int (*cm_print_t)(const char* format, ...);

/** \brief Common callback define */
typedef void (*cm_void_pfn_t)(void);

/** \brief Common void pointer callback define */
typedef void (*cm_voidp_pfn_t)(void*);

/** \brief Assert define */
void cm_assert(const char* ex_str, const char* func, int line);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_DEF_H_
