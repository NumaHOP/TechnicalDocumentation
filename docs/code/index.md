# NumaHOP Architecture

```mermaid
flowchart TB
  subgraph fr[Angular Front-End]
    fr-view[View] 
    fr-ser[Services]
  end

  subgraph ext[External]
    smtp[Mails]
    exp[Exports Targets]
  end

  subgraph be[BackEnd]
    subgraph java[Java Application]
      cont[Rest Controllers]
      ser(Services)
      rep[Repository]
    end
    es[(Elastic Search)]
    db[("MariaDB")]
    fs@{ shape: lin-cyl, label: "disk storage"}
  end

  fr-view <--> fr-ser
  fr-ser <--> |REST API| cont

  cont <--> ser 

  ser <--> smtp
  ser <--> rep 
  ser <--> exp

  rep <--> db & es & fs
```

## NumaHOP Data Input/Output

```mermaid
flowchart LR
    classDef wishNode stroke:#982135, stroke-width: 3, stroke-dasharray: 9,5, stoke-dashoffset: 900, animation: dash 25s linear infinite;

    subgraph l[Legend]
        direction TB
        wio[Connection Wished]:::wishNode
        prot@{shape: das, label: "Protocol"}
        dc>DataCategory]
    end
    style l fill:none,stroke:#D5D9DE,stroke-dasharray:4 4
```
```mermaid
flowchart LR
    subgraph in[Inputs]
        koha[Koha]
        ho[Horizon]
        al[ALMA]
        or[OpenRefine]
        cal[Calames]
        mc[Manual
        Creation]
        dp[Digitization
        Provider]
        id[Internal
        Digitization]
        iiif[IIIF Server]
        img>Images]
        md>MetaData]
    end
    nh((NumaHOP))
    subgraph out[Outputs]
        man@{shape: das, label: "Manual"}
        dsftp@{shape: das, label: "Dedicated SFTP"}
        sftp@{shape: das, label: "Basic SFTP"}
        s3@{shape: das, label: "S3 API"}
        ia[Internet Archive]
        omk[OmekaS]
        lg[Limgalery]
        c[Cantaloup]
        s3b[S3 Buckets]
        cines[CINES]
        cs[Custom Server]
    end

    koha & ho ==> |MarcXML| md
    cal ==> md
    cal & al ==> |EAD| or ==> md
    al ==> md
    mc ==> |CSV, JSON| md

    iiif:::wishNode e1@==> |iiif| img
    dp ==> |Jp2, TIF, PDF, Jpg| img
    id ==> img


    md & img === nh 

    nh === dsftp 
    nh === sftp

    nh === s3
    nh === man
    s3 ==> ia & s3b
    sftp ==> c & lg & cs
    dsftp e2@==> c
    dsftp ==> omk & cines

    classDef wishLink stroke:#982135, stroke-width:5, stroke-dasharray:9,5, stroke-dashoffset:900, animation:dash 25s linear infinite;
    classDef wishNode stroke:#982135, stroke-width: 3, stroke-dasharray: 9,5, stoke-dashoffset: 900, animation: dash 25s linear infinite;
    class e1,e2 wishLink; 
```

## Usefull external documentation
- [angularjs](https://code.angularjs.org/1.5.8/docs/api/)
- [springboot](https://docs.spring.io/spring-boot/3.5/index.html)
