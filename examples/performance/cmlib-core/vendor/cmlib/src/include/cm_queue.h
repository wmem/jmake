/**
 * \file cm_queue.h
 *
 * \brief Queue interface
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_QUEUE_H_
#define __CM_QUEUE_H_

#include "stdint.h"

/** \brief Queue define */
typedef struct cm_queue {
    uint16_t front;
    uint16_t rear;
    uint16_t num;
    uint16_t num_max;
    uint8_t* p_buf;
    uint8_t  elm_size;
} cm_queue_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Initialize the queue
 * \param[in] p_que    : Pointer to the queue
 * \param[in] p_buf    : Pointer to the queue buffer
 * \param[in] elm_size : Queue element size
 * \param[in] num_max  : Queue element count
 * \return 0 Initialize OK
 */
int cm_queue_init(cm_queue_t* p_que,
                  void*       p_buf,
                  uint16_t    elm_size,
                  uint16_t    num_max);

/**
 * \brief Push a element to queue head
 * \param[in] p_que : Pointer to the queue
 * \param[in] p_elm : Pointer to the element
 * \return 0 Push OK
 */
int cm_queue_push_head(cm_queue_t* p_que, const void* p_elm);

/**
 * \brief Push a element to queue
 * \param[in] p_que : Pointer to the queue
 * \param[in] p_elm : Pointer to the element
 * \return 0 Push OK
 */
int cm_queue_push(cm_queue_t* p_que, const void* p_elm);

/**
 * \brief Push a element to queue force
 * \param[in] p_que : Pointer to the queue
 * \param[in] p_elm : Pointer to the element
 * \return 0 Push OK
 */
int cm_queue_push_force(cm_queue_t* p_que, const void* p_elm);

/**
 * \brief Pop a element from queue
 * \param[in] p_que : Pointer to the queue
 * \param[in] p_buf : Pointer to the buffer save data
 * \return 0 Pop data OK
 */
int cm_queue_pop(cm_queue_t* p_que, void* p_buf);

/**
 * \brief Get the special element
 * \param[in] p_que : Pointer to the queue
 * \param[in] num   : The special number element
 * \param[in] p_buf : Buffer to save element
 * \return 0 Get the element OK
 */
int cm_queue_get(cm_queue_t* p_que, uint16_t num, void* p_buf);

/**
 * \brief Get the special element
 * \param[in] p_que : Pointer to the queue
 * \param[in] num   : The special number element
 * \return !NULL Pointer to the special element
 */
void* cm_queue_pos(cm_queue_t* p_que, uint16_t num);

/**
 * \brief Clear all the element in queue
 * \param[in] p_que : Pointer to the queue
 * \return 0 Operate OK
 */
int cm_queue_clr(cm_queue_t* p_que);

/**
 * \brief Is element exist in queue
 * \param[in] p_que  : Pointer to the queue
 * \param[in] p_elm  : Pointer to the element
 * \return 1 Element exist
 */
int cm_queue_exist(cm_queue_t* p_que, void* p_elm);

/**
 * \brief Get the element count in queue
 * \param[in] p_que : Pointer to the queue
 * \return Element count in queue
 */
int cm_queue_count(cm_queue_t* p_que);

/**
 * \brief Is queue empty
 * \param[in] p_que : Pointer to the queue
 * \return 1 Queue is empty
 */
int cm_queue_empty(cm_queue_t* p_que);

/**
 * \brief Is queue full
 * \param[in] p_que : Pointer to the queue
 * \return 1 Queue is full
 */
int cm_queue_full(cm_queue_t* p_que);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_QUEUE_H_
