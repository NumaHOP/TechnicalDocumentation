# The Workflow Module.

In this module the primitive we operate on are workflows. In NumaHOP workflows
are tracking the life-cycle of document units.

A workflow is constituted of states. Each states is either processed
automatically or require some user interaction in order to be processed. Some
states are process automatically and don't require much user interaction such
as the Diffusion, Archiving, Automatic Checks, or Delivery Waiting.

Once the condition required for the state to validate the workflow completes it
and start the next state. Some states can also be processed in parallel such as
diffusion and archiving states.

The workflow is configured with a workflow model. The workflow model to use on
a document unit is configured either on the project, the lot, the train. It can
also be defined on the document unit itself. If a workflow model is not present
it will inherit the model of the parent document unit grouping. (project -> lot
-> train -> document unit)

## Graph of the workflow

```mermaid
flowchart LR
    classDef autoMand fill:#FDE3D8,stroke:#C0341B,stroke-width:2.5px,color:#6E1C0C
    classDef autoOpt  fill:#FEF4EE,stroke:#E08A6C,stroke-width:1.5px,stroke-dasharray:6 3,color:#9C4A2E
    classDef manMand  fill:#B3B9F0,stroke:#33506B,stroke-width:2.5px,color:#17293A
    classDef manOpt   fill:#B4B7BA,stroke:#8CA2B8,stroke-width:1.5px,stroke-dasharray:6 3,color:#000000
    classDef gate     fill:#FFF7E6,stroke:#D98B00,stroke-width:2px,color:#6B4400
    classDef terminal fill:#2F2A28,stroke:#2F2A28,stroke-width:1px,color:#FFFFFF

    subgraph LG[" Legend "]
        direction TB
        L1[[Auto. mandatory]]:::autoMand
        L2[[Auto. optional]]:::autoOpt
        L3[\Manual mandatory/]:::manMand
        L4[\Manual optional/]:::manOpt
    end
    style LG fill:none,stroke:#D5D9DE,stroke-dasharray:4 4,color:#6B7280
```
```mermaid
flowchart TB
    classDef autoMand fill:#FDE3D8,stroke:#C0341B,stroke-width:2.5px,color:#6E1C0C
    classDef autoOpt  fill:#FEF4EE,stroke:#E08A6C,stroke-width:1.5px,stroke-dasharray:6 3,color:#9C4A2E
    classDef manMand  fill:#B3B9F0,stroke:#33506B,stroke-width:2.5px,color:#17293A
    classDef manOpt   fill:#B4B7BA,stroke:#8CA2B8,stroke-width:1.5px,stroke-dasharray:6 3,color:#000000
    classDef gate     fill:#FFF7E6,stroke:#D98B00,stroke-width:2px,color:#6B4400
    classDef terminal fill:#2F2A28,stroke:#2F2A28,stroke-width:1px,color:#FFFFFF

    subgraph HWF["Outside the workflow"]
        import[\"Import and creation of the document units"/]:::manOpt
	    create_condreport[\"Condition report"/]:::manOpt
        auto_save[["Automatic backup"]]:::autoMand
    end
    subgraph PN[" Pre-digitization "]
        start["Start"]:::terminal
        gen[\"Slip generation"/]:::manOpt
        validate_condreport["Condition report validation by the library"]::::manOpt
        presta_validate_condreport[\"Slip and condition report validation by the provider"/]:::manOpt
        prenum_condreport[\"Condition report before digitization by the provider"/]:::manOpt
    end
    subgraph NUM[" Digitization "]
        waiting_num[["Waiting for digitization"]]:::autoMand
        postnum_condreport[\"Condition report after digitization by the provider"/]:::manOpt
        delivery[\"Delivery of the digitized documents"/]:::manMand
        automatic_controls@{ shape: processes, label: "Automatic checks", class: "autoMand" }
        quality_assurance[\"Quality control"/]:::manMand
        prerejection["Document pre-rejection"]
        prevalidation["Document pre-validation"]
        validation[\"Document validation"/]:::manMand
        prestacheck_reports[\"Control reports for the provider"/]:::manOpt
    end
    validate_bibrecord[\"Bibliographic record validation"/]:::manMand
    diff_gate@{ shape: fork, label: "Fork or Join", class: "gate"}
    subgraph DIFF["Diffusion"]
        archival[["Document archiving"]]:::autoOpt
        IAdiffusion[["Document archiving"]]:::autoOpt
        omeka_diffusion[["Omeka diffusion of the document"]]:::autoOpt
        local_diffusion[["Local diffusion of the document"]]:::autoOpt
    end
    _end[" End of the workflow "]:::terminal

    style PN fill:none,stroke:#D5D9DE,stroke-dasharray:4 4,color:#6B7280
    style NUM fill:none,stroke:#D5D9DE,stroke-dasharray:4 4,color:#6B7280
    style DIFF fill:none,stroke:#D5D9DE,stroke-dasharray:4 4,color:#6B7280
    style HWF fill:none,stroke:#D5D9DE,stroke-dasharray:4 4,color:#6B7280

    import --> start

    start --> gen
    gen --> validate_condreport
    create_condreport --> validate_condreport
    validate_condreport --> presta_validate_condreport
    presta_validate_condreport --> prenum_condreport
    prenum_condreport --> waiting_num
    waiting_num --> postnum_condreport 
    postnum_condreport --> delivery
    delivery --> automatic_controls
    automatic_controls --> prerejection & prevalidation 
    prerejection --> waiting_num
    prevalidation --> quality_assurance
    quality_assurance --> validation
    validation --> prestacheck_reports
    prestacheck_reports & validate_bibrecord --> diff_gate
    diff_gate --> archival & IAdiffusion & omeka_diffusion & local_diffusion
    archival & IAdiffusion & omeka_diffusion & local_diffusion --> _end

    _end --> auto_save
```

## Order of states

- DOCUMENT_INITIALISATION
- SLIPS_GENERATION
- VALIDATION_CONDITION_REPORT
- VALIDATION_SLIPS_CONDITION_REPORT
- CONDITION_REPORT_BEFORE_DIGITIZATION
- WAITING_FOR_DIGITIZATION
- CONDITION_REPORT_AFTER_DIGITIZATION
- WAITING_FOR_DELIVERY
- WAITING_FOR_AUTOMATIC_CHECKS
- WAITING_FOR_QUALITY_CONTROL
- DOCUMENT_PREREJECTION
- DOCUMENT_PREVALIDATION
- DOCUMENT_VALIDATION
- BIBLIOGRAPHIC_RECORDS_VALIDATION
- CONTROL_REPPORTS
- DOCUMENT_ARCHIVING
- DOCUMENT_BROADCAST
- DOCUMENT_BROADCAST_OMEKA
- DOCUMENT_BROADCAST_DIGITAL_LIBRARY
- DOCUMENT_BROADCAST_LOCAL
- CLOSING_DOCUMENT

Special state as it is manually inserted in the workflow in case of a rejection
of the state DOCUMENT_PREREJECTION:
- WAITING_FOR_REDELIVERY

Each states holds a status:
- NOT_STARTED
- PENDING
- FINISHED
- CANCELED
- FAILED
- TO_WAIT
- WAITING
- WAITING_NEXT_COMPLETED
- TO_SKIP
- SKIPPED

## Module files Domain objects: Domain Ojects:
- WorkflowModel
- WorkflowGroup
- WorkflowStateModel
- WorkflowStateKey
- WorkflowStateStatus
- DocUnitWorkflow
- DocUnitState (abstract class).
- All states classes implementation.

Services: 
- WorkflowModelService
- WorkflowModelStateService
- WorkflowService
- DocUnitWorkflowService
- WorkflowGroupService
- WorkflowGroupValidationService
- UiWorkflowService
- UiWorkflowGroupService
- UiWorkflowModelService

Controllers:
- WorkflowController
- WorkflowGroupController
- WorkflowModelController

Workflow are created on a document unit when the workflows are started on the
lot level. But once a workflow started its steps can't be modified. When
creating a workflow we use a workflow model. Workflow models are a template of
a workflow. Each state has different statuses when
