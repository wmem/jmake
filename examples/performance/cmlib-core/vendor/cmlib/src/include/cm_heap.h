/**
 * \file cm_heap.h
 *
 * \brief Heap struct interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_HEAP_H_
#define __CM_HEAP_H_

#include "cm_def.h"

/** \brief Heap element */
typedef struct cm_heap_elm {
    int index;
} cm_heap_elm_t;

/**
 * \brief Callback for compare
 * \param[in] data1 : Pointer to data1
 * \param[in] data2 : Pointer to data1
 * \retval = 0  data1 = data2
 * \retval > 0  data1 > data2
 * \retval < 0  data1 < data2
 */
typedef int (*cm_heap_cmp_t)(cm_heap_elm_t* data1, cm_heap_elm_t* data2);

/** \brief Heap struct */
typedef struct cm_heap {
    uint8_t         big_flag;  /**< \brief 0:minimum heap, 1:maximum heap */
    cm_heap_elm_t** p_buf;     /**< \brief Heap buffer */
    uint32_t        count;     /**< \brief Current element count */
    uint32_t        count_max; /**< \brief Max count history */
    uint32_t        capacity;  /**< \brief Capacity */
    cm_heap_cmp_t   pfn_cmp;   /**< \brief Callback for compare data */
} cm_heap_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/** \brief element to data pointer */
#define cm_heap_elm2data(node, type, member) \
    CM_GET_POINTER_FROM_ELE(node, type, member)

/**
 * \brief Initialize Heap
 * \param[in] p_heap    Pointer to heap memory
 * \param[in] big_heap  0:minimum heap, 1:maximum heap
 * \param[in] p_buf     Buffer to storage heap elm
 * \param[in] max_count element count
 * \param[in] pfn_cmp   Callback for compare data
 * \return 0
 */
int cm_heap_init(cm_heap_t*    p_heap,
                 uint8_t       big_heap,
                 void**        p_buf,
                 uint32_t      max_count,
                 cm_heap_cmp_t pfn_cmp);

/**
 * \brief Check the element is in heap memory
 * \param[in] p_heap : Pointer to heap memory
 * \param[in] p_elm  : Pointer to element
 * \return 1 exist in heap, 0 not exist in heap
 */
uint8_t cm_heap_exist(cm_heap_t* p_heap, cm_heap_elm_t* p_elm);

/**
 * \brief Push element to heap
 * \param[in] p_heap : Pointer to heap memory
 * \param[in] p_elm  : Pointer to element
 * \return 0 Push OK
 */
int cm_heap_push(cm_heap_t* p_heap, cm_heap_elm_t* p_elm);

/**
 * \brief Pop first element from heap
 * \param[in] p_heap : Pointer to heap memory
 * \return Pointer to data from heap, if NULL, no more element
 */
cm_heap_elm_t* cm_heap_pop(cm_heap_t* p_heap);

/**
 * \brief Get the first element from heap
 * \param[in] p_heap : Pointer to heap memory
 * \return Pointer to data from heap, if NULL, no more element
 */
cm_heap_elm_t* cm_heap_head(cm_heap_t* p_heap);

/**
 * \brief Remove data from heap
 * \param[in] p_heap : Pointer to heap memory
 * \param[in] p_data : Pointer to data need remove
 * \return 0 remove OK
 */
int cm_heap_remove(cm_heap_t* p_heap, cm_heap_elm_t* p_elm);

/**
 * \brief Test heap is full
 * \param[in] p_heap : Pointer to heap memory
 * \retval 1 Heap is full
 * \retval 0 Heap is not full
 */
uint8_t cm_heap_full(cm_heap_t* p_heap);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_HEAP_H_
