/**
 * \file cm_export.h
 *
 * \brief Compiler export define
 * \note ARMCC will sort section, gcc need config to sort section
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_EXPORT_H_
#define __CM_EXPORT_H_

#include "cm_def.h"
#include "cm_compiler.h"

/** \brief Define export RODATA */
#ifndef CM_EP_RODATA_PRE
#define CM_EP_RODATA_PRE ".cmexport.rodata."
#endif

/** \brief Define export data */
#ifndef CM_EP_DATA_PRE
#define CM_EP_DATA_PRE ".cmexport.data."
#endif

/** \brief Get next index */
#define CM_EP_NEXT(p_cur) \
    ((void*)CM_ALIGN_UP((size_t)(p_cur) + sizeof(*(p_cur)), 16))

/** \brief Define data export */
#define CM_EXPORT_DATA_DEF(Type, name, section, sub_section) \
    Type name   CM_SECTION(CM_EP_DATA_PRE "var." #section "." #sub_section) \
        CM_USED CM_ALIGN(16)

/** \brief Define rodata export */
#define CM_EXPORT_RODATA_DEF(Type, name, section, sub_section) \
    Type name   CM_SECTION(CM_EP_RODATA_PRE "var." #section "." #sub_section) \
        CM_USED CM_ALIGN(16)

/** \brief Define var export */
#define CM_EXPORT_VAR(Type, name, section, ...) \
    CM_EXPORT_RODATA_DEF(Type, name, section, data##__VA_ARGS__)
#define CM_EXPORT_VAR_BEGIN(Type, section) \
    CM_EXPORT_RODATA_DEF(Type, section##_begin, section, begin)
#define CM_EXPORT_VAR_END(Type, section) \
    CM_EXPORT_RODATA_DEF(Type, section##_end, section, end)

/** \brief iterator all the variable form section */
#define CM_EXPORT_VAR_FOREACH(p_each, section) \
    for (p_each = CM_EP_NEXT(&section##_begin); p_each < &section##_end; \
         p_each = CM_EP_NEXT(p_each))

#endif //__CM_EXPORT_H_
