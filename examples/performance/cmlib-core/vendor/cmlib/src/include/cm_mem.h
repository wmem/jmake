/**
 * \file cm_mem.h
 *
 * \brief Memory interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_MEM_H_
#define __CM_MEM_H_

#include "cm_obj.h"

/** \brief Memory part */
typedef struct cm_mem_part {
    const char* name;
    size_t      addr;
    uint32_t    size;
} cm_mem_part_t;

/** \brief Memory part info */
typedef struct cm_mem_part_info {
    const char* name;
    uint32_t    size;
} cm_mem_part_info_t;

/** \brief Memory device info */
typedef struct cm_mem_dev_info {
    const char*               name;
    cm_mem_part_t*            p_part;
    const cm_mem_part_info_t* p_part_info;
    uint8_t                   part_num;
} cm_mem_dev_info_t;

/** \brief Memory device */
typedef struct cm_mem_dev {
    cm_obj_t                 obj;
    size_t                   addr;
    size_t                   size;
    const cm_mem_dev_info_t* p_info;
} cm_mem_dev_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Register a memory device
 * \param[in] p_dev : Pointer to the memory device
 * \param[in] addr  : Memory device start address
 * \param[in] size  : Memory device size
 * \param[in] p_info: Pointer to the memory device configure info
 * \return 0 Register OK
 */
int cm_mem_register(cm_mem_dev_t*            p_dev,
                    size_t                   addr,
                    size_t                   size,
                    const cm_mem_dev_info_t* p_info);

/**
 * \brief Find a memory part by name
 * \param[in] name : Memory part name
 * \return !NULL Pointer to the memory part
 */
cm_mem_part_t* cm_mem_part_find(const char* name);

/**
 * \brief Get the memory part head
 * \return Pointer to the memory head
 */
cm_list_t* cm_mem_head(void);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_MEM_H_
